import { deepEqual, equal, match } from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { build } from "../src/build/index.ts";
import { devFiles } from "./helpers/dev-site.ts";
import { removeSite, writeSite } from "./helpers/site.ts";

const kit = `
import type { Children } from "statosphere";
export type TextOf = (one: string) => string;
export const upper = (one: string): string => one.toUpperCase();
export const make = (mark: number): TextOf => (one) => one + mark;
export const given = { textOf: make(1) };
export const Label = ({ value, textOf }: { value: string; other?: string; textOf?: TextOf }) => <p>{textOf ? textOf(value) : value}</p>;
export function Pressed({ value, textOf }: { value: string; textOf?: TextOf }) { let said = $state(""); return <button type="button" onClick={() => (said = textOf ? textOf(value) : value)}>{said}</button>; }
export const Wrap = ({ value, textOf }: { value: string; textOf?: TextOf }) => <section><Label value={value} textOf={textOf} /></section>;
export const Rest = (props: { value: string; textOf?: TextOf }) => <section><Label {...props} /></section>;
export const Own = ({ value }: { value: string }) => <section><Label value={value} textOf={(one) => one + "!"} /></section>;
export const Field = $context<{ value: string; textOf?: TextOf }>();
export const Root = ({ value, textOf, children }: { value: string; textOf?: TextOf; children: Children }) => <section><Field.Provider value={{ value, textOf }}>{children}</Field.Provider></section>;
export const OwnRoot = ({ value, children }: { value: string; children: Children }) => <section><Field.Provider value={{ value, textOf: (one) => one + "!" }}>{children}</Field.Provider></section>;
export function Shown() {
  const { value, textOf } = $use(Field);
  return <p>{textOf ? textOf(value) : value}</p>;
}
`;
const loose = `
import type { Children } from "statosphere";
export const Loose = $context<{ held: unknown }>();
export const Holder = ({ value, children }: { value: unknown; children: Children }) => <section><Loose.Provider value={{ held: value }}>{children}</Loose.Provider></section>;
export function Told() {
  const { held } = $use(Loose);
  let told = $state("-");
  return <button type="button" onClick={() => (told = JSON.stringify(held))}>{told}</button>;
}
`;

const importsFor = (body: string): string =>
  Object.entries({ kit, loose }).map(([file, text]) => [file, [...text.matchAll(/export (?:const|function) (\w+)/g)].map(([, name]) => name).filter((name) => new RegExp(`\\b${name}\\b`).test(body))] as const)
    .filter(([, names]) => names.length > 0).map(([file, names]) => `import { ${names.join(", ")} } from "../${file}";\n`).join("");
const still = (body: string): string => `${importsFor(body)}export default () => <main>${body}</main>;\n`;
const live = (body: string, setup = 'let at = $state("a");', click = 'at += "b"'): string =>
  `${importsFor(body)}function Live() {\n  ${setup}\n  return <div><button type="button" onClick={() => (${click})}>x</button>${body}</div>;\n}\nexport default () => <main><Live /></main>;\n`;

async function built(name: string, first: string, beside?: string): Promise<{ found: string[]; html: string; other: string }> {
  const site = `uses-apart-${name}`;
  const root = writeSite(site, { ...devFiles, "src/kit.tsx": kit, ...(first.includes("loose") && { "src/loose.tsx": loose }), "src/pages/index.tsx": first, ...(beside !== undefined && { "src/pages/live.tsx": beside }) });
  const { diagnostics } = await build({ root });
  const read = (path: string): string => (existsSync(`${root}/dist/${path}`) ? readFileSync(`${root}/dist/${path}`, "utf8") : "");
  const result = { found: diagnostics.map(({ code, file, message }) => `${code} ${file} ${message}`), html: read("index.html"), other: read("live/index.html") };
  removeSite(site);
  return result;
}

describe("a use that passes no state, beside a page that passes some", () => {
  const uses: readonly [string, string, string][] = [
    ["function", '<Label value="x" textOf={upper} />', "<Label value={at} />"],
    ["call", '<Label value="x" textOf={make(1)} />', "<Label value={at} textOf={upper} />"],
    ["unknown-spread", '<Label value="x" {...given} />', "<Label value={at} textOf={upper} />"],
    ["wrapped", '<Wrap value="x" textOf={make(1)} />', "<Wrap value={at} textOf={upper} />"],
    ["wrapped-function", '<Wrap value="x" textOf={upper} />', "<Label value={at} />"],
    ["spread", '<Rest value="x" textOf={make(1)} />', "<Rest value={at} textOf={upper} />"],
    ["written-in-between", '<Own value="x" />', "<Own value={at} />"],
    ["context", '<Root value="x" textOf={upper}><Shown /></Root>', "<Root value={at}><Shown /></Root>"],
    ["context-call", '<Root value="x" textOf={make(1)}><Shown /></Root>', "<Root value={at} textOf={upper}><Shown /></Root>"],
    ["context-written", '<OwnRoot value="x"><Shown /></OwnRoot>', "<OwnRoot value={at}><Shown /></OwnRoot>"],
    ["constant-condition", '{make(1)("a") === "a1" && <Label value="x" textOf={make(1)} />}', "<Label value={at} textOf={upper} />"],
  ];
  for (const [name, first, beside] of uses) {
    it(`stays as the build wrote it: ${name}`, async () => {
      const alone = await built(name, still(first));
      const both = await built(`${name}-both`, still(first), live(beside));
      deepEqual([alone.found, both.found], [[], []]);
      equal(both.html, alone.html);
      equal(both.html.includes("<script"), false);
      equal(both.other.includes("<script"), true);
    });
  }

  const mixed: readonly [string, string, string][] = [
    ["in a side of a condition", live('{at !== "" && <Label value="x" textOf={make(1)} />}'), live("<Label value={at} textOf={upper} />")],
    ["in a row", live('<ul>{rows.map((row) => <li key={row}>{row}<Label value="x" textOf={make(1)} /></li>)}</ul>', 'let rows = $state(["a"]);', 'rows = [...rows, "b"]'), live("<Label value={at} textOf={upper} />")],
  ];
  for (const [name, first, beside] of mixed) {
    it(`builds alone and beside it, in a live component: ${name}`, async () => {
      const site = name.replaceAll(" ", "-");
      const alone = await built(site, first);
      const both = await built(`${site}-both`, first, beside);
      deepEqual([alone.found, both.found], [[], []]);
      match(both.html, />x1</);
    });
  }

  it("is refused in that page alone where a form is not followed", async () => {
    const { found } = await built("refused", still('<Label value="x" textOf={make(1)} />'), live("<Pressed value={at} textOf={make(1)} />"));
    equal(found.length, 1);
    match(found[0] ?? "", /^SS1131 src\/pages\/live\.tsx /);
  });

  it("takes a form that is not followed where the component only writes with it", async () => {
    const { found, html } = await built("written", still('<Label value="x" textOf={make(1)} />'), live("<Label value={at} textOf={make(1)} />"));
    deepEqual(found, []);
    equal(html.includes("<script"), false);
  });

  it("gives a field declared unknown what JSON can hold, with another page and without", async () => {
    const first = still('<Holder value="fixed"><Told /></Holder>');
    const alone = await built("unknown", first);
    const both = await built("unknown-both", first, live("<Holder value={at}><Told /></Holder>"));
    deepEqual([alone.found, both.found], [[], []]);
    match(alone.html, /fixed/);
    match(both.html, /fixed/);
  });
});
