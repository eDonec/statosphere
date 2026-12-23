import { mkdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const siteRoot = join(repoRoot, ".tmp", "bench-site");

const componentCount = 200;
const staticPageCount = 19;
const dynamicPageCount = 480;
const componentsPerPage = 10;
const componentsPerPost = 5;
const liveEvery = 4;
const variantEvery = 20;
const listVariant = 7;
const resourceVariant = 13;

const pad = (n: number): string => String(n).padStart(3, "0");
const pad2 = (n: number): string => String(n).padStart(2, "0");

const write = (relativePath: string, text: string): void => {
  const target = join(siteRoot, relativePath);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, text, "utf8");
};

const componentSource = (i: number): string => {
  const name = `C${pad(i)}`;
  const inner = i >= 10 ? i - 10 : -1;
  const importLine = inner >= 0 ? `import { C${pad(inner)} } from "./c${pad(inner)}";\n\n` : "";
  const nested = inner >= 0 ? `\n      <C${pad(inner)} label="Nested ${pad(inner)}" />` : "";
  if (i % variantEvery === listVariant) {
    return `${importLine}type Row = { id: string; name: string; url: string; done: boolean };

const start: Row[] = [
  { id: "a", name: "First ${i}", url: "/p00/", done: false },
  { id: "b", name: "Second ${i}", url: "/p01/", done: true },
  { id: "c", name: "Third ${i}", url: "/p02/", done: false },
];

export function ${name}({ label }: { label: string }) {
  let rows = $state(start);
  let picked = $state("");

  return (
    <section class="c${pad(i)}">
      <h2>{label}</h2>
      <a href={\`/p00/#\${picked}\`}>Open</a>
      <ul>
        {rows.map((row, at) => (
          <li key={row.id} class={{ on: picked === row.id }}>
            <a href={row.url}>{row.name}</a>
            {row.done && <em>Done</em>}
            <button onClick={() => (picked = row.id)}>{at + 1}</button>
          </li>
        ))}
      </ul>
      <button onClick={() => (rows = rows.toReversed())}>Reverse</button>${nested}
    </section>
  );
}
`;
  }
  if (i % variantEvery === resourceVariant) {
    return `${importLine}type Entry = { id: number; title: string };

const first: Entry[] = [
  { id: 1, title: "One ${i}" },
  { id: 2, title: "Two ${i}" },
];

const read = (response: Response): Promise<Entry[]> => response.json();

export function ${name}({ label }: { label: string }) {
  const entries = $resource(({ signal }) => fetch("/entries.json", { signal }).then(read), { initial: first, when: "manual" });

  return (
    <section class="c${pad(i)}">
      <h2>{label}</h2>
      <ul aria-busy={entries.loading}>
        {entries.value.map((entry) => (
          <li key={entry.id}>{entry.title}</li>
        ))}
      </ul>
      <button onClick={entries.refresh}>Refresh</button>${nested}
    </section>
  );
}
`;
  }
  if (i % liveEvery === 0) {
    return `${importLine}export function ${name}({ label, step = 1 }: { label: string; step?: number }) {
  let n = $state(0);

  return (
    <section class="c${pad(i)}">
      <h2>{label}</h2>
      <output>{n}</output>
      <button onClick={() => (n += step)}>Add</button>${nested}
    </section>
  );
}
`;
  }
  return `${importLine}export function ${name}({ label }: { label: string }) {
  return (
    <section class="c${pad(i)}">
      <h2>{label}</h2>
      <p>Component ${i}</p>
      <ul>
        <li>a</li>
        <li>b</li>
      </ul>${nested}
    </section>
  );
}
`;
};

const pageSource = (k: number): string => {
  const first = k * componentsPerPage;
  const indices = Array.from({ length: componentsPerPage }, (_, j) => first + j);
  const imports = indices
    .map((i) => `import { C${pad(i)} } from "../components/c${pad(i)}";`)
    .join("\n");
  const items = indices.map((i) => `      <C${pad(i)} label="Item ${pad(i)}" />`).join("\n");
  const next = k + 1 < staticPageCount ? `/p${pad2(k + 1)}/` : "/";
  return `${imports}

export default function Page${pad2(k)}() {
  return (
    <main>
      <h1>Page ${k}</h1>
${items}
      <a href="${next}">Next</a>
    </main>
  );
}
`;
};

const indexSource = `export default function Index() {
  return (
    <main>
      <h1>Bench</h1>
      <ul>
        <li><a href="/p00/">Pages</a></li>
        <li><a href="/posts/0/">First post</a></li>
      </ul>
    </main>
  );
}
`;

const postSource = (): string => {
  const imports = Array.from(
    { length: componentCount },
    (_, i) => `import { C${pad(i)} } from "../../components/c${pad(i)}";`,
  ).join("\n");
  const list = Array.from({ length: componentCount }, (_, i) => `C${pad(i)}`).join(", ");
  return `import type { PageProps } from "statosphere";
${imports}

const components = [${list}];

export function paths() {
  return Array.from({ length: ${dynamicPageCount} }, (_, i) => ({
    params: { id: String(i) },
    props: { n: i },
  }));
}

export default function Post({ props }: PageProps<typeof paths>) {
  const items = Array.from({ length: ${componentsPerPost} }, (_, j) => components[(props.n + j) % ${componentCount}]);
  return (
    <main>
      <h1>Post {props.n}</h1>
      {items.map((Item, j) => (
        <Item label={\`Post \${props.n} item \${j}\`} />
      ))}
      <a href="/">Home</a>
    </main>
  );
}
`;
};

const layoutSource = `import type { LayoutProps } from "statosphere";
import "../site.css";

export default function Layout({ children }: LayoutProps) {
  return (
    <html lang="en">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>Bench</title>
      </head>
      <body>{children}</body>
    </html>
  );
}
`;

rmSync(siteRoot, { recursive: true, force: true });
mkdirSync(siteRoot, { recursive: true });

write("package.json", `${JSON.stringify({ name: "bench-site", private: true, type: "module" }, null, 2)}\n`);
mkdirSync(join(siteRoot, "node_modules"), { recursive: true });
symlinkSync(repoRoot, join(siteRoot, "node_modules", "statosphere"), "junction");

write(
  "tsconfig.json",
  `${JSON.stringify(
    {
      compilerOptions: {
        jsx: "preserve",
        jsxImportSource: "statosphere",
        types: ["statosphere"],
        module: "esnext",
        moduleResolution: "bundler",
        strict: true,
      },
    },
    null,
    2,
  )}\n`,
);

write(
  "stato.config.ts",
  `import { defineConfig } from "statosphere";

export default defineConfig({
  site: "https://bench.example",
});
`,
);

write("public/entries.json", `${JSON.stringify([{ id: 2, title: "Two" }, { id: 3, title: "Three" }, { id: 1, title: "One" }])}\n`);
write("src/site.css", "@utilities;\nbody { margin: 0; }\n");
write("src/pages/_layout.tsx", layoutSource);

for (let i = 0; i < componentCount; i++) {
  write(`src/components/c${pad(i)}.tsx`, componentSource(i));
}

for (let k = 0; k < staticPageCount; k++) {
  write(`src/pages/p${pad2(k)}.tsx`, pageSource(k));
}

write("src/pages/index.tsx", indexSource);
write("src/pages/posts/[id].tsx", postSource());

console.log(siteRoot);
