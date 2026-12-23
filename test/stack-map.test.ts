import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { after, describe, test } from "node:test";
import { build } from "../src/build/index.ts";
import { main } from "../src/cli/main.ts";
import { type DevProject, openDev } from "./helpers/dev.ts";
import { removeSite, writeSite } from "./helpers/site.ts";

const base: Readonly<Record<string, string>> = {
  "stato.config.ts": 'export default { site: "https://example.com" };\n',
  "tsconfig.json": JSON.stringify({
    compilerOptions: { jsx: "preserve", jsxImportSource: "statosphere", types: ["statosphere"], module: "esnext", moduleResolution: "bundler", allowImportingTsExtensions: true, noEmit: true, strict: true },
    include: ["src"],
  }),
  "src/pages/_layout.tsx": 'export default function Layout({ children }: { children: unknown }) {\n  return <html><head><meta charset="utf-8" /></head><body>{children}</body></html>;\n}\n',
  "src/lib/price.ts": "interface Item {\n  price?: { amount: number };\n}\n\nexport function amount(item: Item): number {\n  return item.price!.amount;\n}\n",
  "src/components/row.tsx": [
    'import { amount } from "../lib/price.ts";',
    "",
    "type Props = { item: { price?: { amount: number } } };",
    "",
    "export function Row({ item }: Props) {",
    "  let open = $state(false);",
    "  return (",
    '    <p class="row" title="A row">',
    "      <button onClick={() => (open = !open)}>{open ? 1 : 2}</button>",
    "      <b>{amount(item)}</b>",
    "    </p>",
    "  );",
    "}",
    "",
  ].join("\n"),
  "src/pages/index.tsx": 'import { Row } from "../components/row.tsx";\n\nexport default function Index() {\n  return (\n    <main>\n      <h1>Prices</h1>\n      <Row item={{}} />\n    </main>\n  );\n}\n',
};

const names = new Set<string>();
function site(name: string, extra: Readonly<Record<string, string>> = {}): string {
  names.add(name);
  return writeSite(name, { ...base, ...extra });
}

after(() => {
  for (const name of names) removeSite(name);
});

async function framesOf(root: string): Promise<string[]> {
  let frames: string[] = [];
  await assert.rejects(build({ root, workers: 1 }), (error: Error) => {
    frames = (error.stack ?? "").split("\n").filter((line) => /^\s+at /.test(line)).map((line) => line.trim());
    return true;
  });
  return frames;
}

describe("the stack trace of code that runs in a build", () => {
  test("names the file, line and column of a component and of what it calls", async () => {
    const frames = await framesOf(site("stack-component"));
    assert.equal(frames[0], "at amount (src/lib/price.ts:6:22)");
    assert.equal(frames[1], "at Row (src/components/row.tsx:10:11)");
    assert.ok(!frames.some((frame) => frame.includes(".cache/statosphere")), frames.join("\n"));
  });

  test("names the tag for what the compiler wrote around it", async () => {
    const frames = await framesOf(site("stack-glue", {
      "src/pages/index.tsx": 'const Missing = undefined as unknown as () => string;\n\nexport default function Index() {\n  const title = "a";\n  return (\n    <main title={title}>\n      <h1>{title}</h1>\n      <Missing />\n    </main>\n  );\n}\n',
    }));
    assert.ok(frames.includes("at Index (src/pages/index.tsx:8:7)"), frames.join("\n"));
  });

  test("covers `paths`, the top level of a module and a route that is no page", async () => {
    const paths = await framesOf(site("stack-paths", { "src/pages/index.tsx": "export default () => <p>x</p>;\n", "src/pages/[id].tsx": 'const none = undefined as unknown as string[];\n\nexport const paths = () =>\n  none.map((id) => ({ params: { id } }));\n\nexport default function Page() {\n  return <p>x</p>;\n}\n' }));
    assert.match(paths[0] ?? "", /src\/pages\/\[id\]\.tsx:4:8/);
    const top = await framesOf(site("stack-top", { "src/lib/price.ts": 'export const amount = (item: unknown): number => Number(item);\n\nthrow new Error("top");\n' }));
    assert.match(top[0] ?? "", /src\/lib\/price\.ts:3:7/);
    const route = await framesOf(site("stack-route", { "src/pages/index.tsx": "export default () => <p>x</p>;\n", "src/pages/feed.xml.ts": 'export default function feed(): string {\n  throw new Error("feed");\n}\n' }));
    assert.match(route[0] ?? "", /src\/pages\/feed\.xml\.ts:2:9/);
  });

  test("covers a source package", async () => {
    const frames = await framesOf(site("stack-package", {
      "node_modules/kit/package.json": '{ "name": "kit", "type": "module", "statosphere": true, "exports": { "./*": "./src/*" } }',
      "node_modules/kit/src/bad.tsx": 'export function Bad({ text }: { text: string }) {\n  return <p>{text.trim()}</p>;\n}\n',
      "src/pages/index.tsx": 'import { Bad } from "kit/bad.tsx";\n\nexport default () => <Bad text={undefined as unknown as string} />;\n',
    }));
    assert.match(frames[0] ?? "", /node_modules\/kit\/src\/bad\.tsx:2:19/);
  });

  test("the command prints it, and no map is written", async () => {
    const root = site("stack-command");
    const lines: string[] = [];
    const cwd = process.cwd();
    process.chdir(root);
    try {
      assert.equal(await main(["build"], { out: () => undefined, err: (line) => lines.push(line) }), 1);
    } finally {
      process.chdir(cwd);
    }
    assert.match(lines.join("\n"), /at amount \(src\/lib\/price\.ts:6:22\)/);
    assert.equal(existsSync(join(root, "dist")), false);
  });
});

test("dev names the line after an edit that only moves code", async () => {
  let project: DevProject | undefined;
  try {
    project = await openDev(site("stack-dev"));
    const text = async (): Promise<string> => (await fetch((project as DevProject).url)).text();
    assert.match(await text(), /at amount \(src\/lib\/price\.ts:6:22\)/);
    const open = project;
    await open.after(() => open.write("src/lib/price.ts", `\n\n${readFileSync(join(open.root, "src/lib/price.ts"), "utf8")}`));
    assert.match(await text(), /at amount \(src\/lib\/price\.ts:8:22\)/);
  } finally {
    await project?.close();
  }
});
