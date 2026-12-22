import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import { pathToFileURL } from "node:url";
import { type BuildResult, build } from "../src/build/index.ts";
import { removeSite, writeSite } from "./helpers/site.ts";

const base: Readonly<Record<string, string>> = {
  "tsconfig.json": JSON.stringify({
    compilerOptions: {
      jsx: "preserve",
      jsxImportSource: "statosphere",
      types: ["statosphere"],
      noEmit: true,
      module: "nodenext",
      moduleResolution: "nodenext",
      allowImportingTsExtensions: true,
      strict: true,
    },
    include: ["src"],
  }),
  "stato.config.ts": 'export default { site: "https://example.com" };\n',
  "src/pages/_layout.tsx":
    'export default function Layout({ children }: { children: unknown }) {\n  return <html><head><meta charset="utf-8" /></head><body>{children}</body></html>;\n}\n',
};

const carousel = [
  'import { tick } from "./tick.ts";',
  'import "./carousel.css";',
  "",
  "export const speed = 2;",
  "export default (root: HTMLElement, props?: { interval: number }) => {",
  "  const timer = setInterval(() => tick(root), props?.interval ?? 1000);",
  "  return () => clearInterval(timer);",
  "};",
  "",
].join("\n");
const page = (imports: string, jsx: string): string => `${imports}\nexport default function Page() {\n  return <main>${jsx}</main>;\n}\n`;
const names: string[] = [];

function siteOf(name: string, files: Readonly<Record<string, string>>): string {
  names.push(name);
  return writeSite(name, { ...base, ...files });
}

after(() => names.forEach(removeSite));

function textsOf(dist: string): Record<string, string> {
  const files = readdirSync(dist, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile());
  return Object.fromEntries(files.map((entry) => join(entry.parentPath, entry.name)).sort().map((path) => [path.slice(dist.length + 1).replaceAll("\\", "/"), readFileSync(path, "utf8")]));
}

describe("a site with behaviours and lazy components", () => {
  let root = "";
  let result: BuildResult;
  let texts: Record<string, string> = {};
  const parts = "src/components";

  before(async () => {
    root = siteOf("behaviour-site", {
      [`${parts}/one/carousel.client.ts`]: carousel,
      [`${parts}/one/tick.ts`]: 'import "./tick.css";\nexport const tick = (root: HTMLElement): void => root.scrollBy(1, 0);\n',
      [`${parts}/one/tick.css`]: ".tick { color: red; }\n",
      [`${parts}/one/carousel.css`]: ".carousel { overflow: auto; }\n",
      [`${parts}/two/carousel.client.ts`]: "export default (root: HTMLElement) => {\n  root.hidden = false;\n};\n",
      [`${parts}/three/carousel.client.ts`]: "export default (root: HTMLElement) => {\n  root.hidden = false;\n};\n",
      [`${parts}/toggle.tsx`]: "export function Toggle() {\n  let on = $state(false);\n  return <button aria-pressed={on} onClick={() => (on = !on)}>x</button>;\n}\n",
      [`${parts}/index.ts`]: 'export * from "./toggle.tsx";\n',
      "src/pages/index.tsx": page(
        `import one from "../components/one/carousel.client.ts";\nimport two from "../components/two/carousel.client.ts";\nimport three from "../components/three/carousel.client.ts";\nimport { Toggle } from "../components/index.ts";`,
        '<ul use={one.with({ interval: 40 })} load="visible" /><ul use={one} load="visible" /><ol use={two} /><ol use={three} /><Toggle load={{ media: "print" }} />',
      ),
      "src/pages/about.tsx": page('import one from "../components/one/carousel.client.ts";', "{String(typeof one)}"),
      "src/pages/lazy.tsx": page('import { Toggle } from "../components/index.ts";', '<Toggle load="idle" />'),
    });
    result = await build({ root, workers: 2 });
    texts = textsOf(join(root, "dist"));
  });

  test("the behaviours are roots, their props are written, and each has a chunk of its own", () => {
    assert.deepEqual(result.diagnostics, []);
    const html = texts["index.html"] ?? "";
    const [, one, two, three, toggle] =
      /<ul data-c="([a-z]{4,5})" data-p="\{&quot;interval&quot;:40\}" data-l="visible"><\/ul><ul data-c="\1" data-l="visible"><\/ul><ol data-c="([a-z]{4,5})"><\/ol><ol data-c="([a-z]{4,5})"><\/ol><button aria-pressed="false" data-c="([a-z]{4,5})" data-l="media:print">/.exec(html) ?? [];
    assert.ok(one !== undefined && two !== undefined && three !== undefined && toggle !== undefined, html);
    for (const id of [one, two, three]) assert.ok(Object.keys(texts).some((file) => new RegExp(`^_stato/carousel_client_${id}-[A-Z0-9]{8}\\.js$`).test(file)), id);
    assert.match(html, new RegExp(`[{,]${toggle}:"/_stato/toggle-`));
  });

  test("the chunk calls the default export with the root and the parsed props", async () => {
    const file = Object.keys(texts).find((path) => path.includes("carousel_client") && texts[path]?.includes("setInterval"));
    assert.ok(file !== undefined);
    const attach = ((await import(pathToFileURL(join(root, "dist", file)).href)) as { default: (root: unknown) => () => void }).default;
    const seen: unknown[] = [];
    const { setInterval: real } = globalThis;
    globalThis.setInterval = ((_: unknown, ms: number) => real(() => {}, seen.push(ms) * 1000)) as typeof setInterval;
    try {
      for (const dataset of [{ p: '{"interval":40}' }, {}]) attach({ dataset })();
    } finally {
      globalThis.setInterval = real;
    }
    assert.deepEqual(seen, [40, 1000]);
  });

  test("the stylesheets a behaviour's file reaches are linked where it is rendered and nowhere else", () => {
    const sheets = [...(texts["index.html"] ?? "").matchAll(/<link rel="stylesheet" href="\/([^"]+)"/g)].map((match) => texts[match[1] ?? ""] ?? "").join("");
    assert.match(sheets, /\.tick/);
    assert.match(sheets, /\.carousel/);
    assert.doesNotMatch(texts["about/index.html"] ?? "", /stylesheet|<script/);
    assert.match(texts["about/index.html"] ?? "", /<main>object<\/main>/);
  });

  test("a page whose components are all lazy preloads nothing, counts only its entry, and still lists the chunk", () => {
    const html = texts["lazy/index.html"] ?? "";
    assert.doesNotMatch(html, /modulepreload/);
    const entry = /<script type="module">([\s\S]*?)<\/script>/.exec(html)?.[1] ?? "";
    const report = result.report.pages.find(({ url }) => url === "/lazy/");
    assert.equal(report?.scriptBytes, Buffer.byteLength(entry));
    assert.deepEqual(report?.chunks.map((chunk) => chunk.replace(/-[A-Z0-9]{8}/, "")), ["_stato/toggle.js"]);
  });

  test("two builds are byte-identical", async () => {
    assert.ok((await build({ root, workers: 1 })).ok);
    assert.deepEqual(textsOf(join(root, "dist")), texts);
  });
});

describe("what a build refuses in use and load", () => {
  const spin = "export const speed = 2;\nexport default (root: HTMLElement, props?: { n: number }) => {\n  root.title = String(props?.n);\n};\n";
  const failure = async (name: string, imports: string, jsx: string): Promise<string> => {
    const root = siteOf(name, { "src/spin.client.ts": spin, "src/pages/index.tsx": page(imports, jsx) });
    try {
      const { diagnostics } = await build({ root, workers: 1 });
      return diagnostics.map((d) => `${d.code} ${d.file}`).join("\n");
    } catch (error) {
      return (error as Error).message;
    }
  };

  test("a named import from a .client.ts file", async () => {
    assert.match(await failure("behaviour-named", 'import { speed } from "../spin.client.ts";', "{speed}"), /No matching export in "[^"]*spin\.client\.ts" for import "speed"/);
  });

  test("a use value that is no behaviour, naming the usage", async () => {
    assert.match(await failure("behaviour-value", "const spin = (() => {}) as (root: never) => void;", "<p use={spin} />"), /src\/pages\/index\.tsx:3:19: The value of `use` is function, not a behaviour\./);
  });

  test("a load value that is no strategy, naming the usage", async () => {
    assert.match(
      await failure("behaviour-load", 'import spin from "../spin.client.ts";\nconst when = "later" as "idle";', "<p use={spin} load={when} />"),
      /src\/pages\/index\.tsx:4:30: The value of `load` is "later", which is not a load strategy\./,
    );
  });

  test("props JSON cannot hold", async () => {
    assert.equal(await failure("behaviour-props", 'import spin from "../spin.client.ts";', "<p use={spin.with({ n: Number.NaN })} />"), "SS2020 src/pages/index.tsx");
  });
});
