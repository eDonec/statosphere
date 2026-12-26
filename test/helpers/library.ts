import { pathToFileURL } from "node:url";
import { join } from "node:path";
import { readFileSync } from "node:fs";
import type { LibraryManifest } from "../../src/library/index.ts";
import { build, type BuildResult } from "../../src/build/index.ts";

export const libraryTsconfig = JSON.stringify({
  compilerOptions: { jsx: "preserve", jsxImportSource: "statosphere", types: ["statosphere"], module: "esnext", moduleResolution: "bundler", target: "es2023", strict: true, noEmit: true },
  include: ["src"],
});

export const libraryFiles = (files: Readonly<Record<string, string>>, options = "", name = "@acme/blocks"): Record<string, string> => ({
  "package.json": JSON.stringify({ name, type: "module" }),
  "tsconfig.json": libraryTsconfig,
  "stato.config.ts": `export default { library: { entries: { index: "src/index.ts" } }, ${options} };\n`,
  ...files,
});

export const blocks: Readonly<Record<string, string>> = {
  "src/index.ts": `export { Page } from "./page";\nexport { blocks } from "./blocks";\n`,
  "src/blocks.ts": `import { Card } from "./card";\nimport { Counter } from "./counter";\nimport { Hero } from "./hero";\nexport const blocks = { Card, Counter, Hero };\n`,
  "src/page.tsx": `
import { Head } from "statosphere";
import { blocks } from "./blocks";
import "./page.css";
export interface Node { type: keyof typeof blocks; props?: Record<string, unknown>; children?: Node[] }
const entry = (node: Node): unknown => {
  const Block = blocks[node.type] as (props: Record<string, unknown>) => JSX.Element;
  return <Block {...node.props}>{(node.children ?? []).map(entry) as never}</Block>;
};
export const Page = ({ title, nodes }: { title: string; nodes: Node[] }) => (
  <html lang="en">
    <head><meta charset="utf-8" /></head>
    <body>
      <Head><title>{title}</title></Head>
      {nodes.map(entry) as never}
    </body>
  </html>
);
`,
  "src/page.css": "body { margin: 0 }\n",
  "src/card.tsx": `import "./card.css";\nexport const Card = ({ children, ...rest }: { children?: JSX.Element; id?: string }) => <section {...rest} class="card">{children}</section>;\n`,
  "src/card.css": `.card { background: url("./dot & 1.svg") }\n`,
  "src/dot & 1.svg": `<svg xmlns="http://www.w3.org/2000/svg"/>\n`,
  "src/logo it's.svg": `<svg xmlns="http://www.w3.org/2000/svg"><g/></svg>\n`,
  "src/hero.tsx": `import logo from "./logo it's.svg";\nimport grow from "./grow.client";\nexport const Hero = ({ link }: { link: string }) => <header><img src={logo} alt="" /><a href={link} use={grow}>go</a></header>;\n`,
  "src/grow.client.ts": `import { shared } from "./shared";\nexport default (root: HTMLElement) => { root.title = shared("grown"); };\n`,
  "src/shared.ts": `export const shared = (text: string) => text.toUpperCase() + "!".repeat(3) + [...text].reverse().join("");\n`,
  "src/counter.tsx": `
import icon from "./logo it's.svg";
import { shared } from "./shared";
export function Counter({ start }: { start: number }) {
  let n = $state(start);
  return <button title={n > 3 ? icon : shared("low")} onClick={() => n++}>{n}</button>;
}
`,
};

export async function buildOk(root: string, options: { sourceMaps?: boolean } = {}): Promise<BuildResult> {
  const result = await build({ root, ...options });
  if (!result.ok) throw new Error(JSON.stringify(result.diagnostics, null, 2));
  return result;
}

let loads = 0;

export async function loadLibrary<T>(root: string, entry = "index"): Promise<{ library: LibraryManifest; module: T }> {
  loads += 1;
  return {
    library: JSON.parse(readFileSync(join(root, "dist", "stato-library.json"), "utf8")) as LibraryManifest,
    module: (await import(`${pathToFileURL(join(root, "dist", `${entry}.js`)).href}?${loads}`)) as T,
  };
}
