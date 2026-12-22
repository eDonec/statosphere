const layout = (head = ""): string => `${head}import type { LayoutProps } from "statosphere";
export default function Layout({ children }: LayoutProps) {
  return (
    <html lang="en">
      <head><meta charset="utf-8" /><title>Dev</title></head>
      <body>{children}</body>
    </html>
  );
}
`;

export const devFiles: Readonly<Record<string, string>> = {
  "stato.config.ts": 'export default { site: "https://example.com" };\n',
  "tsconfig.json": JSON.stringify({
    compilerOptions: { jsx: "preserve", jsxImportSource: "statosphere", types: ["statosphere"], module: "esnext", moduleResolution: "bundler", strict: true },
  }),
  "src/pages/_layout.tsx": layout(),
};

export const hotFiles: Readonly<Record<string, string>> = {
  ...devFiles,
  "src/pages/_layout.tsx": layout('import "../site.css";\n'),
  "src/site.css": "h1 { color: rgb(1, 2, 3); }\n",
  "src/components/counter.tsx": `export function Counter({ name }: { name: string }) {
  let n = $state(0);
  return (
    <div class="counter" id={name}>
      <button onClick={() => (n += 1)}>Add</button>
      <output>{n}</output>
    </div>
  );
}
`,
  "src/components/box.tsx": `import type { Children } from "statosphere";
export function Box({ children }: { children: Children }) {
  let shut = $state(false);
  return (
    <section class="box">
      <button class="shut" onClick={() => (shut = !shut)}>Shut</button>
      <i>{shut ? "shut" : "open"}</i>
      <div>{children}</div>
    </section>
  );
}
`,
  "src/components/outer.tsx": `import { Box } from "./box.tsx";
export function Outer() {
  let total = $state(0);
  return (
    <article class="outer">
      <Box><button class="total" onClick={() => (total += 1)}>Total</button><b>{total}</b></Box>
    </article>
  );
}
`,
  "src/components/tips.tsx": `import { Box } from "./box.tsx";
export function Tips() {
  let tip = $state(false);
  return (
    <aside class="tips">
      <button class="tip" onClick={() => (tip = !tip)}>Tip</button>
      <Box>{tip && <em>Hint</em>}</Box>
    </aside>
  );
}
`,
  "src/pages/index.tsx": `import { Counter } from "../components/counter.tsx";
import { Outer } from "../components/outer.tsx";
export default function Home() {
  return (
    <main>
      <h1>Home</h1>
      <input aria-label="Name" />
      <Counter name="first" />
      <Outer />
      <p class="last">Last</p>
    </main>
  );
}
`,
};
