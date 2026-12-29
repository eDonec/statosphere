const keyOf = "const keyOf = (value: unknown): string => (typeof value === \"object\" ? JSON.stringify(value) : String(value));";

export const items: Record<string, string> = {
  "src/item.tsx": `${keyOf}\nexport const Item = ({ value = null }: { value?: unknown }) => <p class="item" data-key={keyOf(value)}>item</p>;`,
  "src/made.tsx": `${keyOf}
export const Made = ({ value }: { value: unknown }) => { const text = keyOf(value); return <p>{text}</p>; };
export const Saying = ({ value }: { value: unknown }) => { const say = (): string => keyOf(value); return <p>{say()}</p>; };
export const Around = ({ value }: { value: unknown }) => <section><Made value={value} /></section>;
`,
  "src/told.tsx": `${keyOf}
export const Told = ({ value }: { value?: unknown }) => {
  let told = $state("");
  return <button type="button" class="told" data-key={keyOf(value)} onClick={() => (told = keyOf(value))}>{told}</button>;
};`,
  "src/pair.tsx": `${keyOf}\nexport const Pair = ({ value, count }: { value: unknown; count: number }) => <p class="pair" data-key={keyOf(value) + count}>pair</p>;`,
  "src/keyed.tsx": `${keyOf}\nexport const Keyed = ({ values }: { values: readonly unknown[] }) => <p class="keyed" data-key={values.map(keyOf).join()}>keyed</p>;`,
  "src/counted.tsx": `${keyOf}
export const Counted = ({ value, count }: { value: unknown; count: number }) => {
  let told = $state("");
  return <button type="button" class="counted" onClick={() => (told = keyOf(value) + count)}>{told}</button>;
};`,
  "src/listed.tsx": `${keyOf}
export const Listed = ({ values }: { values: readonly unknown[] }) => {
  let told = $state("");
  return <button type="button" class="listed" onClick={() => (told = values.map(keyOf).join())}>{told}</button>;
};`,
  "src/over.tsx": `import { Told } from "./told";\nexport const Over = ({ value }: { value?: unknown }) => <section><Told value={value} /></section>;`,
  "src/through.tsx": `import { Item } from "./item";\nexport const Through = ({ value }: { value?: unknown }) => <section><Item value={value} /></section>;`,
  "src/holder.tsx": `${keyOf}
import type { Children } from "statosphere";
export const Field = $context<{ held: unknown }>();
export const Holder = ({ value, children }: { value: unknown; children: Children }) => <section><Field.Provider value={{ held: value }}>{children}</Field.Provider></section>;
export function Reader() {
  const { held } = $use(Field);
  return <p class="reader" data-key={keyOf(held)}>reader</p>;
}
export function Hearing() {
  const { held } = $use(Field);
  let told = $state("");
  return <button type="button" class="hearing" onClick={() => (told = keyOf(held))}>{told}</button>;
}`,
  "src/gen.tsx": `import { Told } from "./told";\nexport const Gen = <T,>({ value }: { value: T }) => <section class="gen"><Told value={value} /></section>;`,
  "src/shown.tsx": "export const Shown = ({ value }: { value: unknown }) => <p>{value}</p>;",
  "src/loose.tsx": `${keyOf}
export const Loose = ({ value }: { value: any }) => {
  let told = $state("");
  return <button type="button" onClick={() => (told = keyOf(value))}>{told}</button>;
};`,
};

// Every use shows its value in \`data-key\`, and a button in its text once it is clicked.
export const page = `
import { Gen } from "../gen";
import { Holder, Reader } from "../holder";
import { Item } from "../item";
import { Keyed } from "../keyed";
import { Pair } from "../pair";
import { Through } from "../through";
import { Told } from "../told";
interface Country { code: string; name: { short: string } }
const all: Country[] = [{ code: "US", name: { short: "us" } }, { code: "CA", name: { short: "ca" } }];
const upper = (text: string): string => text.toUpperCase();

function Live() {
  let at = $state(0);
  let one = $state(all[0] as Country);
  let rows = $state(all);
  return (
    <div class="live">
      <button type="button" class="next" onClick={() => { at += 1; one = all[1] as Country; rows = [...rows.slice(1), { code: "FR", name: { short: "fr" } }]; }}>next</button>
      <Item value={at} />
      <Told value={one} />
      <Item value={one} />
      <Through value={one.code} />
      <Holder value={one.code}><Reader /></Holder>
      <Pair value={one} count={at} />
      <Keyed values={[at, one.code]} />
      <Keyed values={[at, new Date(0), /x/, { upper }]} />
      <Item value={new Date(at)} />
      <Through value={new Date(at)} />
      <ul>{rows.map((row) => <li key={row.code}><Item value={row} /></li>)}</ul>
      <div class="rows">{rows.map((row) => <Item key={row.code} value={row.code} />)}</div>
      <Gen value={at} />
    </div>
  );
}
class Point { x = 1; }
export default () => (
  <main>
    <Live />
    <div class="still">
      <Pair value={new Date(0)} count={1} />
      <Keyed values={[new Date(0), new Point()]} />
      <Told value={{ still: [1] }} />
      <Item value={new Date(0)} />
      <Item value={{ deep: { er: [1, { a: "b" }] } }} />
      <Item />
      <Gen value={["fixed"]} />
    </div>
  </main>
);
`;
