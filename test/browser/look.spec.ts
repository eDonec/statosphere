import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { chromium, expect, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import type { Flags } from "../../src/cli/args.ts";
import { findBrowser, whyNotStarted } from "../../src/cli/browser.ts";
import { look } from "../../src/cli/commands/look.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

test.skip(({ browserName }) => browserName !== "chromium", "stato look starts a browser of its own");
test.describe.configure({ mode: "default" });

const page = (body: string, before = ""): string => `${before}
export default function Page() {
  return <main>${body}</main>;
}
`;

const files: Record<string, string> = {
  ...devFiles,
  "stato.config.ts": 'export default { site: "https://example.com", redirects: { "/old/": "/good/" }, links: "off" };\n',
  "src/components/parts.tsx": `export function Below() {
  let ready = $state("no");
  $client(() => {
    ready = "yes";
  });
  return <p id="below">{ready}</p>;
}
export function Hovered() {
  let n = $state(0);
  return <button type="button" onClick={() => (n += 1)}>{n}</button>;
}
export function Wide() {
  let n = $state(0);
  return <button type="button" onClick={() => (n += 1)}>{n}</button>;
}
export function Broken() {
  let n = $state(0);
  $client(() => {
    n = 1;
    throw new Error("the part is broken");
  });
  return <p>{n}</p>;
}
export function Loud() {
  let n = $state(0);
  $client(() => {
    n = 1;
    console.error("something", { is: "wrong" });
    void Promise.reject(new Error("nobody waits"));
  });
  return <p>{n}</p>;
}
export function Odd() {
  let n = $state(0);
  $client(() => {
    n = 1;
    console.error("clear \\u001b[2J the screen");
  });
  return <p>{n}</p>;
}
export function Asks() {
  let n = $state(0);
  $client(async () => {
    await fetch("/api/none.json").catch(() => {});
    await fetch("https://elsewhere.example/").catch(() => {});
    n = 1;
  });
  return <p>{n}</p>;
}
`,
  "src/pages/index.tsx": page("Home"),
  "src/pages/good.tsx": page(
    '<Hovered load="interact" /><Wide load={{ media: "(min-width: 3000px)" }} /><div style={{ height: "4000px" }} /><Below load="visible" /><div style={{ height: "4000px" }} />',
    'import { Below, Hovered, Wide } from "../components/parts";',
  ),
  "src/pages/broken.tsx": page("<Broken />", 'import { Broken } from "../components/parts";'),
  "src/pages/loud.tsx": page("<Loud />", 'import { Loud } from "../components/parts";'),
  "src/pages/asks.tsx": page('<Asks /><img src="/none.png" alt="" />', 'import { Asks } from "../components/parts";'),
  "src/pages/odd.tsx": page("<Odd />", 'import { Odd } from "../components/parts";'),
  "src/pages/wide.tsx": page('<div style={{ overflow: "auto" }}><p style={{ width: "5000px" }}>In a box</p></div><p id="long" class="a b" style={{ width: "1000px" }}>Long</p>'),
};

interface Looked {
  code: number;
  out: string;
  pages: { url: string; status: number; problems: { kind: string; message: string }[]; notes: string[]; waiting: string[]; picture: string | null }[];
}

const name = "look";
let root = "";

async function run(paths: readonly string[], flags: Flags = {}, at = root): Promise<Looked> {
  const lines: string[] = [];
  const code = await look(at, paths, flags, { out: (line) => lines.push(line), err: (line) => lines.push(line) });
  const out = lines.join("\n");
  return { code, out, pages: flags.report === "json" ? (JSON.parse(out) as Looked).pages : [] };
}

test.beforeAll(async () => {
  try {
    findBrowser();
  } catch {
    process.env.STATO_BROWSER = chromium.executablePath();
  }
  root = writeSite(name, files);
  const built = await build({ root, sourceMaps: true });
  expect(built.ok, JSON.stringify(built.diagnostics)).toBe(true);
});

test.afterAll(() => removeSite(name));

test("a page without a problem is one line, with what waits for the visitor and a picture", async () => {
  const { code, out } = await run(["/good/"]);
  expect(out.split("\n")[0], out).toMatch(/^ok {2}\/good\/ .*Hovered.*Wide/);
  expect(code).toBe(0);
  const picture = /\S+\.png/.exec(out)?.[0] ?? "";
  const png = readFileSync(join(root, picture));
  expect(png.toString("latin1", 1, 4)).toBe("PNG");
  expect(png.readUInt32BE(16)).toBe(1280);
  expect(png.readUInt32BE(20)).toBeGreaterThan(8000);
});

test("a component in the middle of a long page starts", async () => {
  const { pages } = await run(["good"], { report: "json" });
  expect(pages).toEqual([{ url: "/good", status: 200, problems: [], notes: [], waiting: ["Hovered", "Wide"], picture: expect.stringContaining("good.png") }]);
});

test("an error is reported with its place in the source, and the component that did not start by its name", async () => {
  const { code, pages } = await run(["/broken/"], { report: "json" });
  expect(code).toBe(1);
  expect(pages[0]?.problems).toEqual([
    { kind: "error", message: expect.stringMatching(/^Error: the part is broken \(src\/components\/parts\.tsx:20:\d+\)$/) },
    { kind: "not started", message: expect.stringMatching(/^Broken in src\/components\/parts\.tsx/) },
  ]);
});

test("a page whose script never returns is a problem, and the others are still reported", async () => {
  test.setTimeout(90_000);
  const other = "look-endless";
  const at = writeSite(other, {
    ...devFiles,
    "src/components/endless.tsx": "export function Endless() {\n  let n = $state(0);\n  $effect(() => {\n    n = n + 1;\n  });\n  return <p>{n}</p>;\n}\n",
    "src/pages/endless.tsx": page("<Endless />", 'import { Endless } from "../components/endless";'),
    "src/pages/good.tsx": page("Good"),
  });
  expect((await build({ root: at })).ok).toBe(true);
  const { code, pages } = await run(["/endless/", "/good/"], { report: "json" }, at).finally(() => removeSite(other));
  expect(code).toBe(1);
  expect(pages[0]?.problems.at(-1)).toEqual({ kind: "failed", message: "The page was not done after 30 seconds. A script on it may run without end." });
  expect(pages[1]?.problems).toEqual([]);
});

test("what a page prints cannot steer the terminal", async () => {
  const { code, out } = await run(["/odd/"]);
  expect(code).toBe(1);
  expect(out).toContain("clear \u{fffd}[2J the screen");
  expect(out).not.toContain("\u001b");
});

test("each page has a picture of its own", async () => {
  const { pages } = await run(["/good-2", "/good/", "/good/?again"], { report: "json" });
  expect(new Set(pages.map(({ picture }) => picture)).size).toBe(3);
});

test("a console.error and a rejected promise are problems", async () => {
  const { pages } = await run(["/loud/"], { report: "json" });
  expect(pages[0]?.problems.map(({ kind, message }) => `${kind}: ${message}`)).toEqual([
    expect.stringMatching(/^console: something \{.*wrong.*\} \(src\/components\/parts\.tsx:28:/),
    expect.stringMatching(/^error: Error: nobody waits \(src\/components\/parts\.tsx:29:/),
  ]);
});

test("a failed request and a blocked one are problems, each once", async () => {
  const { pages } = await run(["/asks/"], { report: "json" });
  expect(pages[0]?.problems.map(({ kind, message }) => `${kind}: ${message}`).sort()).toEqual([
    expect.stringMatching(/^blocked: https:\/\/elsewhere\.example\/? .*connect-src/),
    "request: /api/none.json answered 404",
    "request: /none.png answered 404",
  ]);
});

test("a page wider than the window names the first element that sticks out", async () => {
  expect((await run(["/wide/"], { width: 1280 })).code).toBe(0);
  const { pages } = await run(["/wide/"], { width: 390, report: "json" });
  expect(pages[0]?.problems).toEqual([{ kind: "wide", message: expect.stringMatching(/^The page is \d+ pixels wide in a window of 390\. The first element that sticks out is <p id="long" class="a b" style="width:1000px">$/) }]);
});

test("an unknown address is a problem, and a redirect is followed", async () => {
  const { code, pages } = await run(["/nowhere/", "/old/"], { report: "json" });
  expect(code).toBe(1);
  expect(pages.map(({ url, status }) => [url, status])).toEqual([["/nowhere/", 404], ["/old/", 200]]);
  expect(pages[0]?.problems).toEqual([{ kind: "status", message: "The server answered 404" }]);
  expect(pages[1]?.problems).toEqual([]);
});

test("without a path every page is opened, in order and with no picture", async () => {
  const { code, pages } = await run([], { report: "json" });
  expect(code).toBe(1);
  expect(pages.map(({ url }) => url)).toEqual(["/", "/asks/", "/broken/", "/good/", "/loud/", "/odd/", "/wide/"]);
  expect(pages.every(({ picture }) => picture === null)).toBe(true);
});

test("a site with a base and with files for addresses is served as its host would", async () => {
  const other = "look-base";
  const at = writeSite(other, { ...files, "stato.config.ts": 'export default { site: "https://example.com", base: "/docs/", urls: "file", links: "off" };\n' });
  try {
    expect((await build({ root: at })).ok).toBe(true);
    const { pages } = await run(["/docs/good.html"], { report: "json" }, at);
    expect(pages[0]).toMatchObject({ status: 200, problems: [], waiting: ["Hovered", "Wide"] });
    expect((await run([], { report: "json" }, at)).pages.map(({ url }) => url)).toContain("/docs/good.html");
  } finally {
    removeSite(other);
  }
});

test("a site that is not built and a library are refused", async () => {
  const other = "look-refused";
  try {
    const empty = writeSite(other, files);
    await expect(run(["/"], {}, empty)).rejects.toThrow(/Run .*stato(?:sphere)? build first/);
    expect(existsSync(join(empty, "dist"))).toBe(false);
    const library = writeSite(other, { "package.json": '{ "name": "lib" }', "stato.config.ts": 'export default { library: { entries: { index: "src/index.ts" } } };\n' });
    await expect(run(["/"], {}, library)).rejects.toThrow(/library/);
  } finally {
    removeSite(other);
  }
});

test("the browser is the one that is named, then the one that is installed", () => {
  const linux = (env: Record<string, string>, ...found: string[]) => () => findBrowser({ platform: "linux", env, exists: (path) => found.includes(path) });
  expect(linux({ STATO_BROWSER: "/my/browser", PATH: "/usr/bin" }, "/my/browser", "/usr/bin/chromium")()).toBe("/my/browser");
  expect(linux({ STATO_BROWSER: "/my/browser" })).toThrow(/STATO_BROWSER names \/my\/browser/);
  expect(linux({})).toThrow(/STATO_BROWSER/);
  if (process.platform !== "win32") expect(linux({ PATH: "/bin:/usr/bin" }, "/usr/bin/chromium")()).toBe("/usr/bin/chromium");
});

test("a browser that cannot make its sandbox is an error that says what to do", () => {
  expect(whyNotStarted("chromium", "FATAL: No usable sandbox! If you are running on Ubuntu 23.10+")).toMatch(/kernel\.apparmor_restrict_unprivileged_userns=0/);
  expect(whyNotStarted("chromium", "Running as root without --no-sandbox is not supported.")).toMatch(/another user/);
});
