import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { after, test } from "node:test";
import { build } from "../src/build/index.ts";
import { devFiles } from "./helpers/dev-site.ts";
import { removeSite, writeSite } from "./helpers/site.ts";

const name = `one-answer-${process.pid}`;
after(() => removeSite(name));

const files = {
  "package.json": '{ "type": "module", "sideEffects": false }',
  "src/components/base.tsx": `export function Base(props: JSX.IntrinsicElements["button"]) {
  let count = $state(0);
  return <button type="button" {...props} data-count={count} onClick={() => (count += 1)} />;
}
`,
  "src/components/pair.tsx": `import { Base } from "./base";
export function Alone({ label }: { label: string }) {
  let isOpen = $state(false);
  return <button type="button" aria-label={label} aria-expanded={isOpen} onClick={() => (isOpen = !isOpen)}>x</button>;
}
export function Beside() {
  let isOpen = $state(false);
  return <i aria-hidden={isOpen} onClick={() => (isOpen = !isOpen)}>x</i>;
}
export function Around({ label }: { label: string }) {
  let isOn = $state(false);
  return <Base aria-label={label} aria-pressed={isOn} onMouseDown={() => (isOn = !isOn)} />;
}
`,
  "src/pages/index.tsx": 'import { Base } from "../components/base";\nimport { Alone, Beside } from "../components/pair";\nexport default () => <main><Base /><Alone label="a" /><Beside /></main>;\n',
};

const rows = {
  "src/lib/words.ts": 'export const first = (value: string): string => `${value}!`;\nexport const second = (value: string): string => `${value}?`;\n',
  "src/components/barrel.tsx": `export { first, second } from "../lib/words";
export function Mark() {
  let isOn = $state(false);
  return <b aria-hidden={isOn} onClick={() => (isOn = !isOn)}>m</b>;
}
`,
  "src/components/parts.tsx": `import { first, second } from "./barrel";
export function Row({ label }: { label: string }) {
  return <li>{first(label)}</li>;
}
export function Said() {
  let text = $state("a");
  return <button type="button" onClick={() => (text = second(text))}>{text}</button>;
}
export function Beside() {
  let isOpen = $state(false);
  return <i aria-hidden={isOpen} onClick={() => (isOpen = !isOpen)}>x</i>;
}
`,
  "src/components/list.tsx": `import { Row } from "./parts";
export function List() {
  let all = $state(["a"]);
  return <ul onClick={() => (all = [...all, "b"])}>{all.map((label) => <Row key={label} label={label} />)}</ul>;
}
`,
  "src/pages/index.tsx": 'import { List } from "../components/list";\nimport { Mark } from "../components/barrel";\nimport { Beside, Said } from "../components/parts";\nexport default () => <main><List /><Mark /><Said /><Beside /></main>;\n',
};

const late = (module: string): string => `export default {
  site: "https://example.com",
  esbuildPlugins: [{ name: "late", setup(build) { build.onResolve({ filter: /${module}(\\.tsx)?$/ }, () => new Promise((done) => setTimeout(done, 300))); } }],
};
`;

const scriptsOf = async (site: Record<string, string>, module: string): Promise<Record<string, string>> => {
  const root = writeSite(name, { ...devFiles, ...site, "stato.config.ts": late(module) });
  assert.deepEqual((await build({ root })).diagnostics, []);
  const folder = join(root, "dist", "_stato");
  return Object.fromEntries(readdirSync(folder).sort().map((file) => [file, readFileSync(join(folder, file), "utf8")]));
};

test("the scripts are the same whichever import of a module esbuild gets its answer for first", async () => {
  assert.deepEqual(await scriptsOf(files, "base"), await scriptsOf(files, "pair"));
});

test("the scripts are the same whether a row or the page asks for a component of a module first", async () => {
  assert.deepEqual(await scriptsOf(rows, "parts"), await scriptsOf(rows, "list"));
});
