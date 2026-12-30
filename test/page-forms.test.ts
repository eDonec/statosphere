import { deepEqual, equal, ok } from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { after, describe, it } from "node:test";
import { build } from "../src/build/index.ts";
import { devFiles } from "./helpers/dev-site.ts";
import { removeSite, writeSite } from "./helpers/site.ts";

const head = `import { type Children, Slot } from "statosphere";
type Click = { onClick?: (event: MouseEvent) => void };
type Given = Omit<JSX.IntrinsicElements["button"], "children"> & { render?: JSX.Element; children?: Children };
`;
const element = (name: string, text: string): string => `import type { Children } from "statosphere";
type Given = Omit<JSX.IntrinsicElements["button"], "children"> & { children?: Children };
export function ${name}({ children, onClick, ...rest }: Given) { let count = $state(0); return <button {...rest} data-count={count} onClick={(event) => { onClick?.(event); count += 1; console.log("${text}"); }}>{children}</button>; }
`;
const files = { ...devFiles, "src/counter.tsx": element("Counter", "code of the counter"), "src/flip.tsx": element("Flip", "code of the switch") };
const texts = { counter: "code of the counter", flip: "code of the switch" };

interface Kind {
  parts: string;
  plain: string;
  give(name: "Counter" | "Flip"): string;
}
const slot = "export const Trigger = ({ render, children, ...rest }: Given) => <Slot of={render ?? <button />} data-part=\"trigger\" {...rest}>{children}</Slot>;";
const render = { plain: "<Trigger onClick={() => console.log(1)}>A</Trigger>", give: (name: string) => `<Trigger render={<${name} />} onClick={() => console.log(1)}>A</Trigger>` };
const kinds: Readonly<Record<string, Kind>> = {
  "an element given as `render`": { parts: slot, ...render },
  "an element given through three parts": {
    parts: `${slot.replace("Trigger", "Low")}
const Middle = ({ children, ...rest }: Given) => <Low {...rest} data-middle="">{children}</Low>;
export const Trigger = ({ children, ...rest }: Given) => <Middle {...rest} data-top="">{children}</Middle>;`,
    ...render,
  },
  "an element given inside one that is given": {
    parts: `export const Hold = ({ render, children, ...rest }: Given) => <Slot of={render ?? <button />} data-hold="" {...rest}>{children}</Slot>;\n${slot}`,
    plain: "<Trigger render={<Hold />} onClick={() => console.log(1)}>A</Trigger>",
    give: (name) => `<Trigger render={<Hold render={<${name} />} />} onClick={() => console.log(1)}>A</Trigger>`,
  },
  "a function that gives the root": {
    parts: "export const Trigger = ({ render, onClick }: Click & { render?: (props: Click) => JSX.Element }) => (render ? render({ onClick }) : <button onClick={onClick}>x</button>);",
    plain: "<Trigger onClick={() => console.log(1)} />",
    give: (name) => `<Trigger render={(props) => <${name} {...props}>B</${name}>} onClick={() => console.log(1)} />`,
  },
  "a component given as a tag": {
    parts: 'export const Trigger = ({ as: Tag = "button", children, onClick }: Click & { as?: "button" | ((props: Click & { children?: Children }) => JSX.Element); children?: Children }) => <Tag onClick={onClick}>{children}</Tag>;',
    plain: "<Trigger onClick={() => console.log(1)}>A</Trigger>",
    give: (name) => `<Trigger as={${name}} onClick={() => console.log(1)}>A</Trigger>`,
  },
  "a child": {
    parts: "export const Trigger = ({ children, onClick }: Click & { children?: Children }) => <section onClick={onClick}>{children}</section>;",
    plain: "<Trigger onClick={() => console.log(1)}>A</Trigger>",
    give: (name) => `<Trigger onClick={() => console.log(1)}><${name}>B</${name}></Trigger>`,
  },
};

const homes: readonly [file: string, names: readonly string[]][] = [["counter", ["Counter"]], ["flip", ["Flip"]], ["parts", ["Trigger", "Hold", "Outer"]]];
const pageOf = (use: string): string => {
  const imports = homes.flatMap(([file, names]) => {
    const taken = names.filter((name) => new RegExp(`\\b${name}\\b`).test(use));
    return taken.length === 0 ? [] : [`import { ${taken.join(", ")} } from "../${file}.tsx";\n`];
  });
  return `${imports.join("")}export default () => <main>${use}</main>;\n`;
};

interface Built {
  html: string;
  scripts: ReadonlyMap<string, string>;
}
const names: string[] = [];
async function pagesOf(name: string, pages: Readonly<Record<string, string>>, more: Readonly<Record<string, string>>): Promise<Record<string, Built>> {
  names.push(name);
  const root = writeSite(name, { ...files, ...more, ...Object.fromEntries(Object.entries(pages).map(([page, text]) => [`src/pages/${page}.tsx`, text])) });
  const { diagnostics } = await build({ root });
  deepEqual(diagnostics, []);
  const all = new Map(readdirSync(join(root, "dist", "_stato")).map((file) => [file, readFileSync(join(root, "dist", "_stato", file), "utf8")]));
  return Object.fromEntries(
    Object.keys(pages).map((page) => {
      const html = readFileSync(join(root, "dist", page, "index.html"), "utf8");
      const scripts = new Map<string, string>();
      const add = (text: string): void => {
        for (const [file, code] of all) {
          if (!text.includes(file) || scripts.has(file)) continue;
          scripts.set(file, code);
          add(code);
        }
      };
      add(html);
      return [page, { html, scripts }];
    }),
  );
}
const holds = ({ scripts }: Built): string[] => Object.entries(texts).flatMap(([name, text]) => ([...scripts.values()].some((code) => code.includes(text)) ? [name] : []));

describe("the script of a page", () => {
  after(() => names.forEach(removeSite));

  Object.entries(kinds).forEach(([kind, { parts, plain, give }], at) => {
    it(`has only what the page gives, for ${kind}`, async () => {
      const more = { "src/parts.tsx": `${head}${parts}\n` };
      const pages = { a: pageOf(plain), b: pageOf(give("Counter")), c: pageOf(give("Flip")), both: pageOf(`${give("Counter")}${give("Flip")}`) };
      const built = await pagesOf(`page-forms-${at}`, pages, more);
      deepEqual(Object.fromEntries(Object.entries(built).map(([page, one]) => [page, holds(one)])), { a: [], b: ["counter"], c: ["flip"], both: ["counter", "flip"] });
      const again = await pagesOf(`page-forms-${at}`, pages, more);
      deepEqual(again, built);
    });

    it(`stays as it is when another page adds a use, for ${kind}`, async () => {
      const more = { "src/parts.tsx": `${head}${parts}\n` };
      const pages = { a: pageOf(plain), a2: pageOf(plain), b: pageOf(give("Counter")), b2: pageOf(give("Counter")) };
      const before = await pagesOf(`page-forms-less-${at}`, pages, more);
      const now = await pagesOf(`page-forms-more-${at}`, { ...pages, c: pageOf(give("Flip")), c2: pageOf(give("Flip")) }, more);
      const sizeOf = ({ scripts }: Built | undefined = { html: "", scripts: new Map() }): number => [...scripts.values()].reduce((all, code) => all + code.length, 0);
      for (const page of Object.keys(pages)) ok(Math.abs(sizeOf(now[page]) - sizeOf(before[page])) < 40, `${page}: ${sizeOf(before[page])} then ${sizeOf(now[page])}`);
    });
  });

  for (const [place, around] of [
    ["a row of a client list", (use: string) => `<ul>{rows.map((row) => <li key={row}>${use}</li>)}</ul>`],
    ["a side that is hidden at first", (use: string) => `{rows.length > 1 && <p>${use}</p>}`],
    ["a side that is a component", (use: string) => `{rows.length > 1 ? ${use} : <i />}`],
  ] as const) {
    it(`has only what the page gives in ${place}`, async () => {
      const more = { "src/parts.tsx": `${head}${slot}\nexport const Outer = ({ children, ...rest }: Given) => <Trigger {...rest} data-outer="">{children}</Trigger>;\n` };
      const live = (give: string): string =>
        pageOf("<Demo />").replace("export default", `import { Counter } from "../counter.tsx";\nimport { Flip } from "../flip.tsx";\nimport { Outer } from "../parts.tsx";\nvoid [Counter, Flip];\nfunction Demo() { let rows = $state([1]); return <section><b onClick={() => (rows = [...rows, rows.length + 1])}>add</b>${around(`<Outer ${give} onClick={() => console.log(1)}>A</Outer>`)}</section>; }\nexport default`);
      const built = await pagesOf(`page-forms-in-${place.replaceAll(" ", "-")}`, { a: live(""), b: live("render={<Counter />}"), c: live("render={<Flip />}") }, more);
      deepEqual(Object.fromEntries(Object.entries(built).map(([page, one]) => [page, holds(one)])), { a: [], b: ["counter"], c: ["flip"] });
    });
  }

  it("keeps its file names when another page gives an element that no page gave", async () => {
    const more = { "src/parts.tsx": `${head}${slot}\n` };
    const pages = { a: pageOf(render.plain), a2: pageOf(render.plain), b: pageOf(render.give("Counter")), b2: pageOf(render.give("Counter")) };
    const before = await pagesOf("page-forms-names", pages, more);
    const now = await pagesOf("page-forms-names", { ...pages, c: pageOf(render.give("Flip")) }, more);
    for (const page of Object.keys(pages)) deepEqual(now[page], before[page], page);
  });

  it("asks for everything at once, at the start or late", async () => {
    const more = { "src/parts.tsx": `${head}${slot}\n` };
    const built = await pagesOf("page-forms-load", { a: pageOf(render.give("Counter")), b: pageOf(render.give("Counter").replace("<Trigger", '<Trigger load="visible"')), c: pageOf(render.give("Flip")) }, more);
    for (const page of ["a", "b"]) {
      const one = built[page] as Built;
      deepEqual(holds(one), ["counter"]);
      for (const file of one.scripts.keys()) ok(one.html.includes(file), `${page}: ${file} is known only from another file`);
    }
  });

  it("is the same for a site whose components have one form", async () => {
    const more = { "src/parts.tsx": `${head}export const Trigger = ({ children, ...rest }: Given) => <button {...rest}>{children}</button>;\nexport const Outer = ({ children, ...rest }: Given) => <Trigger {...rest}>{children}</Trigger>;\n` };
    const { a } = await pagesOf("page-forms-one", { a: pageOf('<Outer onClick={() => console.log(1)}>A</Outer>') }, more);
    equal([...(a as Built).scripts.values()].some((code) => code.includes(".forEach(")), false);
  });
});
