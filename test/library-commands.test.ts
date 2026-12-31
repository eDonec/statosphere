import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { setTimeout } from "node:timers/promises";
import { after, describe, test } from "node:test";
import { build } from "../src/cli/commands/build.ts";
import { main } from "../src/cli/main.ts";
import { blocks, libraryFiles } from "./helpers/library.ts";
import { removeSite, writeSite } from "./helpers/site.ts";

const made = new Set<string>();
const site = (name: string, files: Readonly<Record<string, string>>): string => {
  made.add(name);
  return writeSite(name, files);
};
after(() => made.forEach(removeSite));

function capture() {
  const lines: string[] = [];
  return { lines, text: () => lines.join("\n"), io: { out: (line: string) => lines.push(line), err: (line: string) => lines.push(line) } };
}

async function run(root: string, ...argv: string[]): Promise<{ code: number; text: string }> {
  const { io, text } = capture();
  const code = await main([...argv, "--config", join(root, "stato.config.ts")], io);
  return { code, text: text() };
}

describe("the commands on a library", () => {
  test("stato build writes it and prints its report", async () => {
    const root = site("library-cli-build", libraryFiles(blocks));
    const { code, text } = await run(root, "build", "--verbose");
    assert.equal(code, 0, text);
    assert.match(text, /^Counter .*\n.*\nbudgets/);
  });

  test("dev, preview and --emit are refused", async () => {
    const root = site("library-cli-refused", libraryFiles(blocks));
    for (const command of ["dev", "preview"]) {
      const { code, text } = await run(root, command);
      assert.equal(code, 1);
      assert.match(text, new RegExp(`^stato ${command} serves the pages of a site, and this config builds a library`));
    }
    const { code, text } = await run(root, "build", "--emit", "headers");
    assert.equal(code, 1);
    assert.match(text, /^--emit writes files for the host of a site/);
  });

  test("--watch is refused on a site", async () => {
    const root = site("library-cli-site", { "stato.config.ts": 'export default { site: "https://example.com" };\n' });
    const { code, text } = await run(root, "build", "--watch");
    assert.equal(code, 1);
    assert.match(text, /^--watch builds a library again after an edit, and this config builds a site/);
  });

  test("stato check reads what the entries reach", async () => {
    const root = site("library-cli-check", libraryFiles(blocks));
    assert.deepEqual(await run(root, "check"), { code: 0, text: "" });
    writeFileSync(join(root, "src", "card.tsx"), "export const Card = () => <div className=\"card\"></div>;\n");
    const { code, text } = await run(root, "check");
    assert.equal(code, 1);
    assert.match(text, /SS1010/);
  });

  test("stato explain knows a component by the id its library gives it", async () => {
    const root = site("library-cli-explain", libraryFiles(blocks));
    const { code, text } = await run(root, "explain", "Counter");
    assert.equal(code, 0, text);
    await run(root, "build");
    const { components } = JSON.parse(readFileSync(join(root, "dist", "stato-library.json"), "utf8")) as { components: Record<string, { name: string }> };
    const id = Object.keys(components).find((key) => components[key]?.name === "Counter");
    assert.match(text, new RegExp(`^id: ${id}$`, "m"));
  });
});

test("stato build --watch builds again after an edit, keeps the last output while there is an error, and follows a source package", async () => {
  const root = site("library-watch/app", {
    ...libraryFiles({ ...blocks, "src/index.ts": `export { Page } from "./page";\nexport { Tab } from "kit";\n` }),
    "../kit/package.json": '{ "name": "kit", "statosphere": true, "exports": "./tab.tsx" }',
    "../kit/tab.tsx": "export const Tab = () => <p>first tab</p>;\n",
  });
  made.add("library-watch");
  symlinkSync(join(root, "..", "kit"), join(root, "node_modules", "kit"), "junction");
  const { lines, text, io } = capture();
  let stop = (): void => undefined;
  const stopped = new Promise<void>((done) => {
    stop = done;
  });
  const running = build(root, { watch: true }, io, () => stopped);
  const output = (): string => (existsSync(join(root, "dist", "index.js")) ? readFileSync(join(root, "dist", "index.js"), "utf8") : "");
  const until = async (what: string, met: () => boolean): Promise<void> => {
    for (let waited = 0; !met(); waited += 25) {
      assert.ok(waited < 20_000, `${what} did not come:\n${text()}`);
      await setTimeout(25);
    }
  };
  const settled = (count: number) => until(`build ${count}`, () => lines.filter((line) => line.includes("Watching for edits")).length === count);
  try {
    await settled(1);
    assert.match(output(), /first tab/);
    writeFileSync(join(root, "src", "card.tsx"), 'export const Card = () => <div className="card"></div>;\n');
    await settled(2);
    assert.match(text(), /SS1010[\s\S]*nothing was written/);
    assert.match(output(), /first tab/);
    writeFileSync(join(root, "src", "card.tsx"), 'export const Card = () => <div class="second"></div>;\n');
    await settled(3);
    assert.match(output(), /second/);
    assert.match(lines.at(-1) ?? "", /^Built after src\/card\.tsx in \d+ ms\. Watching for edits/);
    writeFileSync(join(root, "..", "kit", "tab.tsx"), "export const Tab = () => <p>second tab</p>;\n");
    await settled(4);
    assert.match(output(), /second tab/);
  } finally {
    stop();
    assert.equal(await running, 0);
  }
});

test("stato build --watch follows a source package that the first build refuses", async () => {
  const root = site("library-watch-refused/app", {
    ...libraryFiles({ ...blocks, "src/index.ts": `export { Tab } from "kit";\n` }),
    "../kit/package.json": '{ "name": "kit", "statosphere": true, "exports": "./tab.tsx" }',
    "../kit/tab.tsx": 'export const Tab = () => <p className="x">tab</p>;\n',
  });
  made.add("library-watch-refused");
  symlinkSync(join(root, "..", "kit"), join(root, "node_modules", "kit"), "junction");
  const { lines, text, io } = capture();
  let stop = (): void => undefined;
  const stopped = new Promise<void>((done) => {
    stop = done;
  });
  const running = build(root, { watch: true }, io, () => stopped);
  const until = async (what: string, met: () => boolean): Promise<void> => {
    for (let waited = 0; !met(); waited += 25) {
      assert.ok(waited < 20_000, `${what} did not come:\n${text()}`);
      await setTimeout(25);
    }
  };
  const builds = (count: number): Promise<void> => until(`build ${count}`, () => lines.filter((line) => line.includes("Watching for edits")).length >= count);
  try {
    await builds(1);
    assert.match(text(), /SS1010/);
    writeFileSync(join(root, "..", "kit", "tab.tsx"), 'export const Tab = () => <p class="x">tab</p>;\n');
    await builds(2);
    assert.ok(existsSync(join(root, "dist", "index.js")), text());
    writeFileSync(join(root, "src", "index.ts"), `export { Tab } from "kit";\nexport { Bad } from "./bad";\n`);
    writeFileSync(join(root, "src", "bad.tsx"), 'export const Bad = () => <p className="x">bad</p>;\n');
    await until("the refusal", () => text().split("SS1010").length > 2);
    const before = lines.length;
    await setTimeout(300);
    writeFileSync(join(root, "..", "kit", "tab.tsx"), 'export const Tab = () => <p class="y">tab</p>;\n');
    await until("a build after the kit", () => lines.slice(before).some((line) => line.includes("Watching for edits")));
  } finally {
    stop();
    assert.equal(await running, 0);
  }
});

test("the test hook serves a library, with the ids of its build", async () => {
  const root = site("library-hook", {
    ...libraryFiles({
      ...blocks,
      "src/counter.test.tsx": `
import assert from "node:assert/strict";
import { test } from "node:test";
import { render } from "statosphere/test";
import { Counter } from "./counter";
import { Hero } from "./hero";
test("a library component", async () => {
  const { html, live, captures } = await render(<Counter start={5} />);
  assert.deepEqual([live, captures], [["Counter"], [{ component: "Counter", values: [5] }]]);
  assert.match(html, new RegExp('data-c="' + process.env.COUNTER_ID + '"'));
});
test("an asset has an address", async () => {
  assert.match((await render(<Hero link="/x" />)).html, /<img src="\\/_stato\\/logo it's-[A-Z0-9]{8}\\.svg"/);
});
`,
    }),
  });
  assert.equal((await run(root, "build")).code, 0);
  const { components } = JSON.parse(readFileSync(join(root, "dist", "stato-library.json"), "utf8")) as { components: Record<string, { name: string }> };
  const id = Object.keys(components).find((key) => components[key]?.name === "Counter") ?? "";
  const { NODE_TEST_CONTEXT: _context, ...env } = process.env;
  const tested = spawnSync(process.execPath, ["--import", "statosphere/register", "--test", "src/**/*.test.tsx"], { cwd: root, encoding: "utf8", env: { ...env, COUNTER_ID: id } });
  assert.equal(tested.status, 0, tested.stdout + tested.stderr);
});
