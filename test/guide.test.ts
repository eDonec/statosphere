import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { availableParallelism } from "node:os";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import { build } from "../src/build/index.ts";
import { check } from "../src/cli/commands/check.ts";
import { type DiagnosticCode, definitions, format } from "../src/compiler/diagnostics/index.ts";
import { removeSite, repoRoot, writeSite } from "./helpers/site.ts";

const guideRoot = join(repoRoot, "docs", "guide");

const pending: readonly DiagnosticCode[] = ["SS1020", "SS1151", "SS1900"];

const inBrowser = "`stato dev` finds it in the browser, where the page runs";
const notTriggered: Readonly<Partial<Record<DiagnosticCode, string>>> = {
  SS4001: inBrowser,
  SS4002: inBrowser,
  SS4003: inBrowser,
  SS4004: inBrowser,
  SS4005: inBrowser,
  SS4006: inBrowser,
};

const typeErrorToo: ReadonlySet<DiagnosticCode> = new Set(["SS1010", "SS1013", "SS1020", "SS1151"]);

const topicLimit = 6144;
const errorLimit = 2048;
const totalLimit = 200 * 1024;

interface Block {
  section: string;
  language: string;
  path: string | undefined;
  line: number;
  text: string;
}

interface Page {
  name: string;
  code: DiagnosticCode | undefined;
  text: string;
  blocks: readonly Block[];
}

function blocksOf(text: string, name: string): Block[] {
  const blocks: Block[] = [];
  let section = "";
  let open: { language: string; path: string | undefined; line: number; lines: string[] } | undefined;
  for (const [index, line] of text.split("\n").entries()) {
    if (open !== undefined) {
      if (line === "```") {
        blocks.push({ section, language: open.language, path: open.path, line: open.line, text: `${open.lines.join("\n")}\n` });
        open = undefined;
      } else open.lines.push(line);
      continue;
    }
    if (line.startsWith("```")) {
      const [language = "", path] = line.slice(3).trim().split(/\s+/);
      open = { language, path, line: index + 1, lines: [] };
    } else if (line.startsWith("## ")) section = line.slice(3).trim();
  }
  assert.equal(open, undefined, `docs/guide/${name}: the code block of line ${open?.line} is not closed`);
  return blocks;
}

function pagesIn(folder: string): Page[] {
  const root = join(guideRoot, folder);
  if (!existsSync(root)) return [];
  return readdirSync(root)
    .filter((file) => file.endsWith(".md"))
    .sort()
    .map((file) => {
      const name = folder === "" ? file : `${folder}/${file}`;
      const text = readFileSync(join(root, file), "utf8").replaceAll("\r\n", "\n");
      const code = folder === "errors" ? (file.replace(/\.md$/, "").toUpperCase() as DiagnosticCode) : undefined;
      return { name, code, text, blocks: blocksOf(text, name) };
    });
}

const topics = pagesIn("");
const errors = pagesIn("errors");
const pages = [...topics, ...errors];

const isModule = ({ language }: Block): boolean => language === "tsx" || language === "ts";

interface Unit {
  page: Page;
  refused: boolean;
  blocks: readonly Block[];
  label: string;
}

function unitsOf(page: Page): { modules: Unit[]; sites: Unit[] } {
  const where = (block: Block) => `docs/guide/${page.name}:${block.line}`;
  const isRefused = (section: string) => page.code !== undefined && section === "Refused";
  const modules = page.blocks
    .filter((block) => isModule(block) && block.path === undefined)
    .map((block): Unit => ({ page, refused: isRefused(block.section), blocks: [block], label: where(block) }));
  const groups = new Map<string, Block[]>();
  for (const block of page.blocks) {
    if (block.path === undefined) continue;
    const key = page.code === undefined ? "" : block.section;
    groups.set(key, [...(groups.get(key) ?? []), block]);
  }
  const sites = [...groups].map(([section, blocks]): Unit => ({ page, refused: isRefused(section), blocks, label: blocks.map(where).join(", ") }));
  return { modules, sites };
}

const units = pages.map(unitsOf);
const isPending = ({ page, refused }: Unit): boolean => refused && page.code !== undefined && !definitions.has(page.code);
const modules = units.flatMap((unit) => unit.modules).filter((unit) => !isPending(unit));
const sites = units.flatMap((unit) => unit.sites).filter((unit) => !isPending(unit));

const tsconfig = JSON.stringify({
  compilerOptions: { jsx: "preserve", jsxImportSource: "statosphere", types: ["statosphere", "node"], module: "esnext", moduleResolution: "bundler", moduleDetection: "force", strict: true, skipLibCheck: true },
});

const configOf = (links: "error" | "off"): string => `import { defineConfig } from "statosphere";

export default defineConfig({ site: "https://example.com", links: "${links}" });
`;

const layout = `import type { LayoutProps } from "statosphere";

export default function Root({ children }: LayoutProps) {
  return (
    <html lang="en">
      <head>
        <meta charset="utf-8" />
      </head>
      <body>{children}</body>
    </html>
  );
}
`;

const home = `export default function Home() {
  return <main>Home</main>;
}
`;

const everyModule = "src/pages/every-module.tsx";

function importsOf(paths: readonly string[]): string {
  const found = paths.filter((path) => /^src\/.*\.tsx?$/.test(path) && !path.startsWith("src/pages/") && !/\.(client|test|d)\.tsx?$/.test(path));
  return `${found.map((path) => `import "../${path.slice("src/".length).replace(/\.tsx?$/, "")}";`).join("\n")}\n${home}`;
}

interface Found {
  code: string | undefined;
  file: string | undefined;
  text: string;
}

function foundIn(text: string): Found {
  const [, code, file] = /^(SS\d{4}) {2}(.+?):\d+:\d+(?:\n|$)/.exec(text) ?? [];
  if (code !== undefined) return { code, file, text };
  const [, at, type] = /^(.+?):\d+:\d+: (TS\d+): /.exec(text) ?? [];
  return { code: type, file: at, text };
}

async function checkSite(root: string): Promise<Found[]> {
  const found: Found[] = [];
  const add = (text: string) => void found.push(foundIn(text));
  const status = await check(root, {}, { out: add, err: add });
  if (status !== 0 && found.length === 0) add("`stato check` failed and printed nothing");
  return found;
}

async function buildSite(root: string): Promise<Found[]> {
  try {
    const { diagnostics } = await build({ root, workers: 1 });
    return diagnostics.map((d) => ({ code: d.code, file: d.file, text: format(d, existsSync(join(root, d.file)) ? readFileSync(join(root, d.file), "utf8") : "") }));
  } catch (error) {
    const [, code, file] = /\b(SS\d{4}) {2}(.+?):\d+:\d+\n/.exec(String(error)) ?? [];
    return [{ code, file, text: String(error) }];
  }
}

const results = new Map<Unit, readonly Found[]>();
const written: string[] = [];

function write(name: string, files: Readonly<Record<string, string>>): string {
  written.push(name);
  return writeSite(name, files);
}

async function runModules(name: string, units: readonly Unit[]): Promise<void> {
  const files = new Map(
    units.map((unit, index): [string, Unit] => [`src/blocks/${unit.page.name.replace(/\W+/g, "-")}-${index}.${unit.blocks[0]?.language}`, unit]),
  );
  const root = write(name, {
    "tsconfig.json": tsconfig,
    "stato.config.ts": configOf("error"),
    "src/pages/_layout.tsx": layout,
    "src/pages/index.tsx": importsOf([...files.keys()]),
    ...Object.fromEntries([...files].map(([path, unit]) => [path, unit.blocks[0]?.text ?? ""])),
  });
  const found = await checkSite(root);
  for (const [path, unit] of files) results.set(unit, found.filter((entry) => entry.file === path || (entry.file === undefined && entry.text.includes(path))));
  const lost = found.filter(({ file, text }) => ![...files.keys()].some((path) => file === path || (file === undefined && text.includes(path))));
  assert.equal(lost.map(({ text }) => text).join("\n\n"), "", "every error of the blocks without a path is in one of them");
}

async function runSite(name: string, unit: Unit): Promise<void> {
  const own = Object.fromEntries(unit.blocks.map((block) => [block.path, block.text]));
  const files: Record<string, string> = {
    "tsconfig.json": tsconfig,
    "stato.config.ts": configOf(unit.page.code === undefined ? "off" : "error"),
    "src/pages/_layout.tsx": layout,
    "src/pages/index.tsx": home,
    ...own,
  };
  const root = write(name, { ...files, [everyModule]: importsOf(Object.keys(own)) });
  const checked = await checkSite(root);
  rmSync(join(root, everyModule));
  const built = checked.some(({ code }) => code === undefined || !code.startsWith("SS3")) ? [] : await buildSite(root);
  results.set(unit, [...checked, ...built]);
}

async function inParallel(tasks: readonly (() => Promise<void>)[]): Promise<void> {
  const left = [...tasks];
  const lane = async (): Promise<void> => {
    for (let task = left.shift(); task !== undefined; task = left.shift()) await task();
  };
  await Promise.all(Array.from({ length: Math.max(2, Math.min(6, availableParallelism() - 1)) }, lane));
}

describe("the guide", () => {
  test("has a page for every code and a code for every page", () => {
    const known = new Set<string>([...definitions.keys(), ...pending]);
    assert.deepEqual(errors.map(({ code }) => code), [...known].sort());
  });

  test("fits its size", () => {
    for (const page of pages) {
      const limit = page.code === undefined ? topicLimit : errorLimit;
      const bytes = Buffer.byteLength(page.text);
      assert.ok(bytes <= limit, `docs/guide/${page.name} is ${bytes} bytes, over ${limit}`);
    }
    const total = pages.reduce((sum, { text }) => sum + Buffer.byteLength(text), 0);
    assert.ok(total <= totalLimit, `docs/guide is ${total} bytes, over ${totalLimit}`);
  });

  for (const page of pages) {
    test(`${page.name} starts with a title and a summary of one line`, () => {
      const [title = "", second, summary = "", fourth] = page.text.split("\n");
      assert.match(title, page.code === undefined ? /^# \S/ : new RegExp(`^# ${page.code}: \\S`), "line 1 is the title");
      assert.equal(second, "", "line 2 is empty");
      assert.match(summary, /^[^\s#`>-]|^`[^`]/, "line 3 is the summary");
      assert.equal(fourth, "", "the summary is one line");
    });

    test(`${page.name} opens its code blocks as the format says`, () => {
      const seen = new Set<string>();
      for (const block of page.blocks) {
        const at = `docs/guide/${page.name}:${block.line}`;
        assert.match(block.language, /^(tsx|ts|text|sh|json|css)$/, `${at} has a language of the format`);
        if (block.path === undefined) continue;
        assert.doesNotMatch(block.path, /^\/|\\|(^|\/)\.\.(\/|$)|:/, `${at} has a path in the site`);
        const key = page.code === undefined ? block.path : `${block.section} ${block.path}`;
        assert.ok(!seen.has(key), `${at} writes ${block.path} a second time`);
        seen.add(key);
      }
    });

    if (page.code === undefined) continue;
    test(`${page.name} shows the code refused and then accepted`, () => {
      const headings = [...page.text.matchAll(/^## (.+)$/gm)].map(([, heading]) => heading);
      assert.deepEqual(headings, ["Refused", "Accepted", "Also accepted"].slice(0, headings.length === 3 ? 3 : 2));
      for (const section of ["Refused", "Accepted"]) assert.ok(page.blocks.some((block) => block.section === section && isModule(block)), `a block after ## ${section}`);
    });
  }
});

describe("the code of the guide", () => {
  before(async () => {
    await inParallel([
      () => runModules("guide-accepted", modules.filter(({ refused }) => !refused)),
      () => runModules("guide-refused", modules.filter(({ refused }) => refused)),
      ...sites.map((unit, index) => () => runSite(`guide-site-${index}`, unit)),
    ]);
  });
  after(() => {
    for (const name of written) removeSite(name);
  });

  for (const unit of [...modules, ...sites]) {
    const { page, refused, label } = unit;
    const expected = refused && page.code !== undefined && notTriggered[page.code] === undefined ? page.code : undefined;
    test(`${label} ${expected === undefined ? "gives nothing" : `gives exactly ${expected}`}`, () => {
      const found = results.get(unit) ?? [];
      const printed = `${label}\n${found.map(({ text }) => text).join("\n\n")}`;
      const isExpected = ({ code }: Found) => code === expected || (page.code !== undefined && typeErrorToo.has(page.code) && code?.startsWith("TS") === true);
      assert.deepEqual(expected === undefined ? found : found.filter((entry) => !isExpected(entry)), [], printed);
      if (expected !== undefined) assert.ok(found.some(({ code }) => code === expected), `${printed}\nnothing is reported, and the page is about ${expected}`);
    });
  }

  for (const [code, reason] of Object.entries(notTriggered)) {
    test(`${code} is not triggered here, because ${reason}`, () => {
      assert.ok(definitions.has(code as DiagnosticCode) && errors.some((page) => page.code === code));
    });
  }
});
