import { deepEqual, equal } from "node:assert/strict";
import { after, describe, test } from "node:test";
import { openEmitter } from "./helpers/emit.ts";

const values: readonly (readonly [name: string, value: string, module: string])[] = [
  ["in place", "(n) => { console.log(n); }", ""],
  ["by a name", "tell", "const tell = (n: number): void => { console.log(n); };"],
  ["as a member", "acts.tell", "const acts = { tell: (n: number): void => { console.log(n); } };"],
];
const providers: readonly (readonly [name: string, state: string, open: string, close: string])[] = [
  ["a live provider", "let last = $state(0);", "<div title={String(last)} onClick={() => (last += 1)}>", "</div>"],
  ["a plain provider", "", "<div>", "</div>"],
];
const readers: readonly (readonly [name: string, reader: string])[] = [
  ["a handler", "const bar = $use(Bar); return <button type=\"button\" onClick={() => bar.FIELD?.(bar.value)}>v</button>;"],
  ["a pattern", "const { FIELD, value } = $use(Bar); return <button type=\"button\" onClick={() => FIELD?.(value)}>v</button>;"],
  ["an effect", "const bar = $use(Bar); $effect(() => { bar.FIELD?.(bar.value); }); return <b>v</b>;"],
  ["a text", "const bar = $use(Bar); return <b title={String(bar.FIELD?.(bar.value))}>v</b>;"],
];
const cases = providers.flatMap(([provider, state, open, close]) => values.flatMap(([way, value, module]) => readers.map(([reader, body]) => ({
  name: `${way}, from ${provider}, read in ${reader}`,
  source: `import type { Children } from "statosphere";
const Bar = $context<{ value: number; FIELD?: ((n: number) => void) | undefined }>({ value: 0 });
${module}
function Meter({ value, children }: { value: number; children: Children }) { ${state} return ${open}<Bar.Provider value={{ value, FIELD: ${value} }}>{children}</Bar.Provider>${close}; }
function Value() { ${body} }
export function Page() { let n = $state(1); return <section><button type="button" onClick={() => (n += 1)}>x</button><Meter value={n}><Value /></Meter></section>; }
`,
}))));

describe("a function in a field of a context compiles the same whether its name starts with on or not", () => {
  const open = (field: string) => {
    const emitter = openEmitter(`field-names-${field}`, Object.fromEntries(cases.map(({ source }, index) => [`src/a${index}.tsx`, source.replaceAll("FIELD", field)])));
    after(() => emitter.close());
    return (index: number): string => {
      const { diagnostics, client, server } = emitter.emit(`src/a${index}.tsx`);
      deepEqual(diagnostics, []);
      return `${client?.code}\n${server?.code}`;
    };
  };
  const [plain, named] = [open("upAct"), open("onAct")];
  for (const [index, { name }] of cases.entries()) test(name, () => equal(named(index).replaceAll("onAct", "upAct"), plain(index)));
});
