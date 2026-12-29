import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { type DevProject, openDev } from "../helpers/dev.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, repoRoot, writeSite } from "../helpers/site.ts";
import { styleFiles, styles } from "../helpers/style-order.ts";

const fixtures = join(repoRoot, "fixtures", "diagnostics");
const folders = readdirSync(fixtures).filter((name) => /^ss4\d{3}$/.test(name));

test("a URL attribute bound to state is written alike by the build and the browser on a site with a base", async ({ page }, info) => {
  const site = `checks-url-base-${info.project.name}`;
  let project: DevProject | undefined;
  try {
    project = await openDev(
      writeSite(site, {
        ...devFiles,
        "stato.config.ts": 'export default { site: "https://example.com", base: "/docs/", urls: "file" };\n',
        "src/pages/index.tsx": `export function Links() {
  let to = $state("/");
  let bad = $state("javascript:alert(1)");
  return <p><button onClick={() => { to = "/next/"; bad = "/good/"; }}>Go</button><a href={to}>A</a><a href={bad}>B</a></p>;
}
export default function Page() {
  return <Links />;
}
`,
      }),
      {},
      "/docs/",
    );
    const warnings: string[] = [];
    page.on("console", (message) => {
      if (/^SS\d/.test(message.text())) warnings.push(message.text());
    });
    await page.goto(new URL("/docs/", project.url).href);
    await expect(page.locator("[data-c]"), project.log.join("\n")).toHaveAttribute("data-enhanced", "");
    const hrefs = (): Promise<(string | null)[]> => Promise.all([0, 1].map((at) => page.locator("a").nth(at).getAttribute("href")));
    expect(await hrefs()).toEqual(["/", "#"]);
    await page.waitForTimeout(200);
    expect(warnings).toEqual([]);
    await page.locator("button").click();
    expect(await hrefs()).toEqual(["/next/", "/good/"]);
  } finally {
    await project?.close();
    removeSite(site);
  }
});

test("controls that name no `value` report nothing", async ({ page }, info) => {
  const site = `checks-controls-${info.project.name}`;
  let project: DevProject | undefined;
  try {
    project = await openDev(
      writeSite(site, {
        ...devFiles,
        "src/pages/index.tsx": `export function Controls() {
  let on = $state(false);
  return <p><input type="checkbox" checked={on} onChange={() => (on = !on)} /><input type="radio" checked={on} /><input type="button" disabled={on} /><input type="hidden" title={String(on)} /></p>;
}
export default function Page() {
  return <Controls />;
}
`,
      }),
    );
    const warnings: string[] = [];
    page.on("console", (message) => {
      if (/^SS\d/.test(message.text())) warnings.push(message.text());
    });
    await page.goto(project.url);
    await expect(page.locator("[data-c]"), project.log.join("\n")).toHaveAttribute("data-enhanced", "");
    await page.waitForTimeout(200);
    expect(warnings).toEqual([]);
  } finally {
    await project?.close();
    removeSite(site);
  }
});

test("SS4005 names a key that is missing, `null` or `undefined`", async ({ page }, info) => {
  const site = `checks-missing-key-${info.project.name}`;
  const list = (name: string, key: string): string => `export function ${name}() {
  let people = $state<{ id: number | null | undefined }[]>([]);
  $client(() => {
    people = [{ id: 1 }, { id: ${key} }];
  });
  return <ul>{people.map((p) => <li key={p.id}>x</li>)}</ul>;
}
`;
  let project: DevProject | undefined;
  try {
    const source = `${list("Nulls", "null")}${list("Missing", "undefined")}export default function Page() {\n  return <main><Nulls /><Missing /></main>;\n}\n`;
    project = await openDev(writeSite(site, { ...devFiles, "src/pages/index.tsx": source }));
    const warnings: string[] = [];
    page.on("console", (message) => {
      if (/^SS\d/.test(message.text())) warnings.push(message.text());
    });
    await page.goto(project.url);
    await expect.poll(() => warnings.length, project.log.join("\n")).toBe(2);
    for (const key of ["null", "undefined"]) expect(warnings.some((text) => text.startsWith("SS4005") && text.includes(`A row of this list has the key \`${key}\`.`))).toBe(true);
  } finally {
    await project?.close();
    removeSite(site);
  }
});

test("SS4001 compares a text of each form, alone and beside elements", async ({ page }, info) => {
  const site = `checks-texts-${info.project.name}`;
  let project: DevProject | undefined;
  try {
    const source = `export function Texts() {
  let n = $state(1);
  const told = $derived(typeof document === "undefined" ? 0 : n);
  return <div><button onClick={() => (n += 1)}>x</button><p>{told}</p><p>{told ? "browser" : ""}</p><p>{told}<b>first</b></p><p><b>a</b>{told}<b>after</b>{told ? "last" : "build"}</p>{[0, 1].map((at) => <p>{n > 0 && <i>{told ? "browser " + at : ""}</i>}<u>{told ? "browser" : ""}</u></p>)}</div>;
}
export default function Page() {
  return <Texts />;
}
`;
    project = await openDev(writeSite(site, { ...devFiles, "src/pages/index.tsx": source }));
    const warnings: string[] = [];
    page.on("console", (message) => {
      if (/^SS\d/.test(message.text())) warnings.push(message.text().slice(0, 6));
    });
    await page.goto(project.url);
    await expect.poll(() => warnings.length, project.log.join("\n")).toBe(7);
    expect([...new Set(warnings)]).toEqual(["SS4001"]);
  } finally {
    await project?.close();
    removeSite(site);
  }
});

test("a style whose names meet is no difference at the start of a page", async ({ page }, info) => {
  test.slow();
  const site = `checks-style-${info.project.name}`;
  let project: DevProject | undefined;
  try {
    const behind = { name: "an entry that follows state behind a group", style: `{ "margin-top": "3px", margin: \`\${n}px\`, "padding-left": \`\${n}px\` }` };
    const pending = { name: "a group of a custom property before another entry", style: `{ margin: n % 2 ? "var(--a)" : "var(--b)", "margin-top": "3px", "padding-left": \`\${n}px\` }` };
    project = await openDev(writeSite(site, { ...devFiles, ...styleFiles([behind, pending, ...styles]) }));
    const warnings: string[] = [];
    page.on("console", (message) => {
      if (/^SS\d/.test(message.text())) warnings.push(message.text());
    });
    await page.goto(project.url);
    await expect(page.locator("[data-c]:not([data-enhanced])"), project.log.join("\n")).toHaveCount(0);
    await page.waitForTimeout(300);
    expect(warnings).toEqual([]);
  } finally {
    await project?.close();
    removeSite(site);
  }
});

test("SS4001 tells a style of another value, priority or order of a group from one in another order", async ({ page }, info) => {
  const site = `checks-style-differs-${info.project.name}`;
  const pairs: readonly (readonly [server: string, browser: string, differs: boolean])[] = [
    ["margin: 4px; padding-left: 1px", "padding-left: 1px; margin: 4px", false],
    ["margin: var(--a); padding-left: 1px", "padding-left: 1px; margin: var(--a)", false],
    ["--a:1; color: red", "color: red; --a: 1", false],
    ["margin-top: 3px; margin: 4px", "margin: 4px; margin-top: 3px", true],
    ["margin: 4px; padding-left: 1px", "margin: 4px; padding-left: 2px", true],
    ["margin: 4px; padding-left: 1px", "margin: 4px", true],
    ["margin: 4px", "margin: 4px !important", true],
    ["margin: var(--a)", "margin: var(--b)", true],
    ["--a: 1", "--a: 2", true],
  ];
  let project: DevProject | undefined;
  try {
    project = await openDev(writeSite(site, devFiles));
    const reported: { index: number; values: string[] }[] = [];
    page.on("request", (request) => {
      if (request.url().endsWith("/report")) reported.push(request.postDataJSON());
    });
    await page.goto(project.url);
    await page.evaluate(`import("/_stato/dev.js").then(({ $same }) => {
      ${JSON.stringify(pairs)}.forEach(([server, browser], at) => {
        const element = document.createElement("p");
        element.setAttribute("style", server);
        $same(element, "none", at, (copy) => copy.setAttribute("style", browser));
      });
    })`);
    await expect.poll(() => reported.length).toBeGreaterThan(0);
    await page.waitForTimeout(100);
    expect(reported.map(({ index }) => index)).toEqual(pairs.flatMap(([, , differs], at) => (differs ? [at] : [])));
    expect(reported.at(-1)?.values).toEqual(["--a: 1;", "--a: 2;"]);
  } finally {
    await project?.close();
    removeSite(site);
  }
});

test("a check hides an error of the author's expression and reports one of the emitted code", async ({ page }, info) => {
  const site = `checks-own-${info.project.name}`;
  let project: DevProject | undefined;
  try {
    project = await openDev(writeSite(site, devFiles));
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(project.url);
    await page.evaluate(`import("/_stato/dev.js").then(({ $same }) => {
      const run = (write) => $same(document.createElement("p"), "none", 0, write);
      run(() => null.field);
      run(() => missing);
      run(() => $shop.label);
      run(() => $("section"));
      run(() => { $text(); const $text = 0; });
    })`);
    await expect.poll(() => errors.length).toBe(1);
    expect(errors[0]).toContain("$text");
  } finally {
    await project?.close();
    removeSite(site);
  }
});

for (const name of folders) {
  const code = name.toUpperCase();
  for (const side of ["trigger", "near-miss"]) {
    test(`${code} ${side} reports ${side === "trigger" ? `only ${code}` : "nothing"}`, async ({ page }, info) => {
      const site = `checks-${name}-${side}-${info.project.name}`;
      const source = readFileSync(join(fixtures, name, `${side}.tsx`), "utf8");
      let project: DevProject | undefined;
      try {
        project = await openDev(writeSite(site, { ...devFiles, "src/pages/index.tsx": source }));
        const warnings: string[] = [];
        page.on("console", (message) => {
          if (/^SS\d/.test(message.text())) warnings.push(message.text());
        });
        await page.goto(project.url);
        await expect(page.locator("[data-c]"), project.log.join("\n")).toHaveCount(1);
        if (side === "trigger") await expect.poll(() => warnings.length).toBeGreaterThan(0);
        else {
          await expect(page.locator("[data-c]")).toHaveAttribute("data-enhanced", "");
          await page.waitForTimeout(200);
        }
        expect([...new Set(warnings.map((text) => text.slice(0, 6)))]).toEqual(side === "trigger" ? [code] : []);
        if (side !== "trigger") return;
        expect(warnings[0]).toContain("src/pages/index.tsx:");
        await expect(page.locator("stato-overlay .warnings pre").first()).toContainText(code);
        expect(project.log.join("\n")).toContain(code);
      } finally {
        await project?.close();
        removeSite(site);
      }
    });
  }
}
