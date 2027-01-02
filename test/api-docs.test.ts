import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import { runes } from "../src/compiler/ts/nodes.ts";
import { defaults } from "../src/config/defaults.ts";
import { type HoverServer, startHovers } from "./helpers/hover.ts";
import { removeSite, repoRoot, writeSite } from "./helpers/site.ts";

const mark = "¦";

const marked: Readonly<Record<string, string>> = {
  "stato.config.ts": `import { defineConfig } from "statosphere";
export default ¦defineConfig({
  ¦site: "https://example.com",
  ¦base: "/",
  ¦srcDir: "src",
  ¦outDir: "dist",
  ¦publicDir: "public",
  ¦assetsDir: "_stato",
  ¦urls: "directory",
  ¦scripts: "modules",
  ¦entry: "inline",
  ¦css: "split",
  ¦target: "es2022",
  ¦csp: false,
  ¦budgets: { ¦component: 1, ¦pageJs: 1, ¦pageHtml: 1, ¦captures: 1 },
  ¦redirects: {},
  ¦links: "error",
  ¦load: { ¦visibleMargin: "1px", ¦idleTimeout: 1 },
  ¦speculation: false,
  ¦esbuildPlugins: [],
  ¦workers: "auto",
});
`,
  "library.config.ts": `import { defineConfig } from "statosphere";
export default defineConfig({
  ¦library: { ¦entries: { index: "src/index.ts" }, ¦mount: true },
  ¦outDir: "dist",
  ¦assetsDir: "_stato",
  ¦css: "split",
  ¦target: "es2022",
  ¦scripts: "modules",
  ¦budgets: { ¦component: 1 },
  ¦load: { ¦visibleMargin: "1px" },
  ¦esbuildPlugins: [],
});
`,
  "src/runes.tsx": `import { Head, raw, Slot } from "statosphere";
import behaviour from "./focus.client";
const Texts = ¦$context<string>();
const Live = ¦$context.¦live<{ open: boolean }>();
export const store = ¦$store({ mode: "a" }, { ¦persist: "local", ¦key: "k", ¦version: 1, ¦migrate: () => ({ mode: "a" }), ¦reflect: { mode: "data-mode" } });
export function Part() {
  let none = ¦$state<string>();
  let given = ¦$state<number>(0);
  let found = ¦$state(0);
  const twice = ¦$derived(found * 2);
  const one = ¦$ref<HTMLInputElement>();
  const many = ¦$ref.¦all<HTMLElement>();
  const id = ¦$id();
  const text = ¦$use(Texts);
  const first = ¦$resource(async ({ ¦signal }) => String(signal.aborted), { ¦initial: "", ¦when: "manual" });
  const second = ¦$resource(async ({ ¦signal }) => String(signal.aborted), { ¦when: "manual" });
  ¦$effect(() => void [first.¦value, first.¦loading, first.¦error, first.¦refresh]);
  ¦$client(() => void [second.¦value, second.¦loading, second.¦error, second.¦refresh, ¦$dev]);
  return (
    <Texts.¦Provider value="a">
      <Live.¦Provider value={{ open: true }}>
        <¦Head><title>{text}</title></¦Head>
        <¦Slot ¦of={<b />}>{¦raw("a")}</¦Slot>
        <input id={id} ¦ref={one} ¦use={behaviour.¦with({ a: 1 })} ¦load="idle" value={none} />
        <Part ¦key={given} ¦load="visible" />
        {[1].map((n) => <i ¦key={n} ref={many}>{twice}</i>)}
      </Live.Provider>
    </Texts.Provider>
  );
}
`,
};

const files: Readonly<Record<string, string>> = {
  "tsconfig.json": JSON.stringify({
    compilerOptions: { jsx: "preserve", jsxImportSource: "statosphere", types: ["statosphere"], module: "esnext", moduleResolution: "bundler", strict: true, noEmit: true },
    include: ["*.ts", "src"],
  }),
  "src/focus.client.ts": "export default (root: HTMLElement, props: { a: number }) => void [root, props];\n",
};

const entries: Readonly<Record<string, string>> = {
  statosphere: "dist/index.d.ts",
  "statosphere/library": "dist/library/index.d.ts",
  "statosphere/mount": "dist/mount/index.d.ts",
  "statosphere/test": "dist/test/index.d.ts",
};

const members: readonly (readonly [file: string, names: readonly string[]])[] = [
  ["dist/index.d.ts", ["PageProps", "LayoutProps"]],
  ["dist/config/define.d.ts", ["Budgets", "LoadOptions", "CommonConfig", "SiteConfig", "LibraryConfig"]],
  ["dist/cli/visitor.d.ts", ["Visitor", "VisitOptions", "VisitAnswer", "VisitPage"]],
  ["dist/library/render-page.d.ts", ["RenderPageOptions", "PageWarning", "RenderedPage"]],
  ["dist/library/render.d.ts", ["RenderPageError"]],
  ["dist/mount/hole.d.ts", ["HoleOptions"]],
  ["dist/mount/mount.d.ts", ["MountOptions", "Mount"]],
  ["dist/test/index.d.ts", ["Capture", "AttachTarget", "Rendered"]],
];

function exportsOf(text: string): string[] {
  const declared = [...text.matchAll(/^export (?:declare )?(?:async )?(?:function|type|interface|class|const) (\w+)/gm)].map(([, name]) => name as string);
  const passed = [...text.matchAll(/^export (?:type )?\{([^}]*)\}/gm)].flatMap(([, names]) => (names as string).split(",").map((name) => name.replace(/\btype\b/, "").trim()).filter(Boolean));
  return [...new Set([...declared, ...passed])];
}

function membersOf(text: string, name: string): { member: string; at: number }[] {
  const start = text.search(new RegExp(`^(?:export )?(?:declare )?(?:interface|class) ${name}\\b`, "m"));
  assert.notEqual(start, -1, `${name} is declared`);
  const body = text.slice(start, text.indexOf("\n}", start));
  return [...body.matchAll(/^ {4}(?:readonly )?(\w+)(?=\??[:(<])/gm)].filter(([, member]) => member !== "constructor").map((found) => ({ member: found[1] as string, at: start + found.index + found[0].length - 1 }));
}

const docsOf = (hover: string): string => hover.slice(hover.lastIndexOf("\n```\n", hover.indexOf("\n```\n") + 1) + 5).trim();

describe("the docs an editor shows for the public names", () => {
  let server: HoverServer;
  let root = "";
  const places: { file: string; name: string; line: number; at: number }[] = [];

  before(async () => {
    const written: Record<string, string> = { ...files };
    for (const [file, text] of Object.entries(marked)) {
      const [first = "", ...rest] = text.split(mark);
      let clean = first;
      for (const part of rest) {
        places.push({ file, name: /^\$?\w+/.exec(part)?.[0] ?? "", line: clean.split("\n").length, at: clean.length });
        clean += part;
      }
      written[file] = clean;
    }
    for (const [index, [entry, file]] of Object.entries(entries).entries()) {
      let text = "import type {";
      for (const name of exportsOf(readFileSync(join(repoRoot, file), "utf8"))) {
        places.push({ file: `src/entry${index}.ts`, name, line: 1, at: text.length + 1 });
        text += ` ${name},`;
      }
      written[`src/entry${index}.ts`] = `${text} } from "${entry}";\n`;
    }
    root = writeSite("api-docs", written);
    server = await startHovers(root);
  });

  after(async () => {
    await server.stop();
    removeSite("api-docs");
  });

  test("every rune, option, attribute and export has docs where it is used", async () => {
    const bare: string[] = [];
    for (const { file, name, line, at } of places) {
      if (docsOf(await server.hover(join(root, file), at)) === "") bare.push(`${file}:${line} ${name}`);
    }
    assert.deepEqual(bare, []);
  });

  test("every member of a public interface has docs", async () => {
    const bare: string[] = [];
    for (const [file, names] of members) {
      const text = readFileSync(join(repoRoot, file), "utf8");
      for (const name of names) {
        const found = membersOf(text, name);
        assert.notEqual(found.length, 0, `${name} has members`);
        for (const { member, at } of found) if (docsOf(await server.hover(join(repoRoot, file), at)) === "") bare.push(`${name}.${member}`);
      }
    }
    assert.deepEqual(bare, []);
  });

  test("a hover names the default that the config has", async () => {
    const { budgets, load, csp: _, ...plain } = defaults();
    const wrong: string[] = [];
    for (const file of ["stato.config.ts", "library.config.ts"]) {
      for (const [name, value] of Object.entries({ ...plain, ...budgets, ...load })) {
        const place = places.find((one) => one.file === file && one.name === name);
        if (place === undefined) {
          if (file === "stato.config.ts") wrong.push(`${name} is not in the sample config`);
          continue;
        }
        const docs = docsOf(await server.hover(join(root, file), place.at));
        const named = [...docs.matchAll(/@default\*?\s*(?:—\s*)?`?([^`\n]+)`?/g)].map(([, text]) => text?.trim());
        if (named.length !== 1 || named[0] !== JSON.stringify(value)) wrong.push(`${file} ${name}: ${JSON.stringify(named)} is not ${JSON.stringify(value)}`);
      }
    }
    assert.deepEqual(wrong, []);
  });

  test("the sample holds every rune", () => {
    const shown = new Set(places.map(({ name }) => name));
    assert.deepEqual(runes.filter((rune) => !shown.has(rune)), []);
  });

  test("a name without docs is found", () => {
    assert.equal(docsOf("```tsx\nfunction $state<number>(initial: number): number\n```\n"), "");
    assert.equal(docsOf("```tsx\nfunction $state<number>(initial: number): number\n```\nA value."), "A value.");
  });
});
