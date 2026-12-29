import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { build } from "../src/build/index.ts";
import { devFiles } from "./helpers/dev-site.ts";
import { removeSite, writeSite } from "./helpers/site.ts";

const library = `import type { JSX } from "statosphere";

export function Button({ to, ...props }: { to?: string } & Omit<JSX.IntrinsicElements["button"], "ref">) {
  const Tag = to === undefined ? "button" : "span";
  return <Tag {...props} />;
}

export function Input(props: JSX.IntrinsicElements["input"]) {
  return <input {...props} />;
}

export function Search({ query, onQuery, order }: { query?: string; onQuery?: (query: string) => void; order?: string }) {
  return <form><input value={query} onInput={(event) => onQuery?.(event.currentTarget.value)} /><select value={order}><option>a</option><option>b</option></select></form>;
}

export function Wrapped(props: JSX.IntrinsicElements["input"]) {
  return <p><Input {...props} /></p>;
}

export function Shown({ value }: { value?: string }) {
  return <p><Input value={value} /></p>;
}
`;

const cases: readonly (readonly [name: string, woken: number | undefined, uses: string])[] = [
  ["a held tag and no control", undefined, '<Button title={text} onClick={() => (text = "b")} />'],
  ["a control given only a handler", undefined, "<Input onInput={(event) => (text = event.currentTarget.value)} />"],
  ["a control given only a value", undefined, "<Input value={text} />"],
  ["a wrapped control given only a handler", undefined, "<Wrapped onInput={(event) => (text = event.currentTarget.value)} />"],
  ["one use with a value and another with a handler", undefined, "<Input value={text} /><Input onInput={(event) => (text = event.currentTarget.value)} />"],
  ["a control given both", 1, "<Input value={text} onInput={(event) => (text = event.currentTarget.value)} />"],
  ["a wrapped control given both", 1, "<Wrapped value={text} onInput={(event) => (text = event.currentTarget.value)} />"],
  ["a control given both beside one given only a handler", 1, '<Input value={text} onInput={(event) => (text = event.currentTarget.value)} /><Input onInput={() => (text = "")} />'],
  ["a wrapper that takes only a value, beside a control given both", 2, "<Shown value={text} /><Input value={text} onInput={(event) => (text = event.currentTarget.value)} />"],
  ["a wrapper that takes only a value", undefined, "<Shown value={text} />"],
  ["a use that gives only the value of the control beside it", 2, '<Search query={text} onQuery={(query) => (text = query)} /><Search order={text} />'],
];

for (const [index, [name, woken, uses]] of cases.entries()) {
  test(`${name}: ${woken === undefined ? "has no code for what came before the script" : `tells ${woken}`}`, async () => {
    const site = `heard-controls-${index}`;
    const used = [...new Set([...uses.matchAll(/<([A-Z]\w+)/g)].map(([, tag]) => tag))].join(", ");
    const root = writeSite(site, {
      ...devFiles,
      "src/components/library.tsx": library,
      "src/components/uses.tsx": `import { ${used} } from "./library.tsx";\nexport function Uses() {\n  let text = $state("");\n  return <section>${uses}<b onClick={() => (text = "a")}>{text}</b></section>;\n}\n`,
      "src/pages/index.tsx": 'import { Uses } from "../components/uses.tsx";\nexport default () => <main><Uses /></main>;\n',
    });
    try {
      const { diagnostics } = await build({ root });
      assert.deepEqual(diagnostics, []);
      const dist = join(root, "dist", "_stato");
      const chunks = readdirSync(dist).filter((file) => file.endsWith(".js")).map((file) => readFileSync(join(dist, file), "utf8"));
      assert.equal(chunks.some((text) => /\$early|\$given\?\.\w+\)/.test(text)), woken !== undefined);
      if (woken === undefined) return;
      const parent = chunks.find((text) => /\.\$given=\{(?!get )/.test(text)) ?? "";
      const tail = parent.slice(parent.lastIndexOf(".$given={"));
      assert.equal([...tail.matchAll(/\b(\w+)\((\w+)(?:,\w+)?\)(?=[,;])/g)].filter(([, , given]) => new RegExp(`\\b${given}=[^,;]*querySelector`).test(parent)).length, woken);
    } finally {
      removeSite(site);
    }
  });
}
