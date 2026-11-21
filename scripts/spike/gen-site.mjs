import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
export const siteDir = join(here, "out", "site");
export const COMPONENTS = 200;
export const STATIC_PAGES = 20;
export const DYNAMIC_PAGES = 480;
export const WEIGHT = Number(process.env.SPIKE_WEIGHT ?? 50);

function write(path, text) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
}

export function serverComponent(i, marker = "") {
  const child = i > 0 ? `import { C${i - 1} } from "./c${i - 1}.ts";\n` : "";
  const nested = i % 10 !== 0 ? ` + C${i - 1}({ title: props.title, items: props.items.slice(0, 2) })` : "";
  return `import { esc, attr } from "./html.ts";
${child}export interface Props${i} { title: string; items: readonly string[]; }
const table${i} = new Map<string, number>(Array.from({ length: ${WEIGHT} }, (_, n) => ["k" + n, n * ${i + 1}]));
export function C${i}(props: Props${i}): string {
  let rows = "";
  for (const item of props.items) rows += "<li" + attr("data-n", String(table${i}.get("k" + (item.length % 50)))) + ">" + esc(item) + "</li>";
  return "<section class=\\"c${i}\\"><h2>" + esc(props.title) + "${marker}</h2><ul>" + rows + "</ul></section>"${nested};
}
`;
}

export function authorComponent(i, marker = "") {
  const child = i > 0 ? `import { C${i - 1} } from "./c${i - 1}.tsx";\n` : "";
  return `import { format, type Item } from "../lib/data.ts";
${child}export interface Props${i} { title: string; items: readonly Item[]; mode: "a" | "b" | "c"; }
export function C${i}(props: Props${i}) {
  const first = props.items[0];
  const label = format(first, props.mode);
  const count = props.items.length * ${i + 1};
  return (
    <section class="c${i}">
      <h2>{props.title}${marker}</h2>
      <p data-count={count}>{label}</p>
      <ul>{props.items.map((item) => <li>{item.name}: {item.price}</li>)}</ul>
    </section>
  );
}
`;
}

export function generate() {
  rmSync(siteDir, { recursive: true, force: true });

  write(join(siteDir, "tsconfig.json"), JSON.stringify({
    compilerOptions: {
      target: "esnext", module: "esnext", moduleResolution: "bundler", strict: true,
      jsx: "preserve", noEmit: true, allowImportingTsExtensions: true, skipLibCheck: true,
      lib: ["esnext", "dom"],
    },
    include: ["src/author"],
  }, null, 2));

  write(join(siteDir, "src/author/jsx.d.ts"), `declare namespace JSX {
  type Element = string;
  interface IntrinsicElements { [name: string]: Record<string, unknown>; }
}
`);
  write(join(siteDir, "src/author/lib/data.ts"), `export interface Item { name: string; price: number; tags: readonly string[]; }
export function format(item: Item | undefined, mode: "a" | "b" | "c") {
  if (!item) return { text: "", mode };
  return { text: item.name + " " + item.price.toFixed(2), mode, tagCount: item.tags.length };
}
`);
  for (let i = 0; i < COMPONENTS; i++) {
    write(join(siteDir, `src/author/components/c${i}.tsx`), authorComponent(i));
  }

  write(join(siteDir, "src/server/html.ts"), `const map: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };
export function esc(value: string): string { return value.replace(/[&<>"]/g, (c) => map[c]!); }
export function attr(name: string, value: string): string { return " " + name + '="' + esc(value) + '"'; }
`);
  for (let i = 0; i < COMPONENTS; i++) {
    write(join(siteDir, `src/server/c${i}.ts`), serverComponent(i));
  }
  for (let p = 0; p < STATIC_PAGES; p++) {
    const uses = Array.from({ length: 10 }, (_, n) => (p * 10 + n) % COMPONENTS);
    write(join(siteDir, `src/server/page${p}.ts`), `${uses.map((u) => `import { C${u} } from "./c${u}.ts";`).join("\n")}
export function render(props: { title: string; items: readonly string[] }): string {
  return "<!doctype html><html><head><meta charset=\\"utf-8\\"><title>" + props.title + "</title></head><body>"
    + ${uses.map((u) => `C${u}(props)`).join("\n    + ")}
    + "</body></html>";
}
`);
  }
  write(join(siteDir, "src/server/blog.ts"), `import { C5 } from "./c5.ts";
import { C55 } from "./c55.ts";
import { C155 } from "./c155.ts";
export class Post { constructor(readonly slug: string, readonly title: string, readonly items: readonly string[]) {} }
export function paths(): { params: { slug: string }; props: Post }[] {
  return Array.from({ length: ${DYNAMIC_PAGES} }, (_, n) => ({
    params: { slug: "post-" + n },
    props: new Post("post-" + n, "Post " + n, Array.from({ length: 20 }, (_, k) => "item " + n + "/" + k)),
  }));
}
export function render(props: Post): string {
  return "<!doctype html><html><head><meta charset=\\"utf-8\\"><title>" + props.title + "</title></head><body>"
    + C5(props) + C55(props) + C155(props) + (props instanceof Post ? "<!--post-->" : "<!--NOT-A-POST-->") + "</body></html>";
}
`);
  write(join(siteDir, "src/server/entry.ts"), `${Array.from({ length: STATIC_PAGES }, (_, p) => `import * as page${p} from "./page${p}.ts";`).join("\n")}
import * as blog from "./blog.ts";
export const staticPages = [${Array.from({ length: STATIC_PAGES }, (_, p) => `page${p}`).join(", ")}];
export { blog };
`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  generate();
  console.log("generated", siteDir);
}
