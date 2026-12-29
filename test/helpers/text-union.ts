export const texts = `type Fn = (n: number) => string | number;
type Item = { id: number; mark: string | number };
const Shown = ({ k, empty, id }: { k: string | number; empty?: number | undefined; id: string }) => <p id={id}><b>{k}</b><i>{empty ?? ""}</i><u>is {k}!</u></p>;
function Fill({ id, textOf, children }: { id: string; textOf: Fn; children: (given: { k: string | number }) => string | number }) {
  let k = $state(1);
  return <p id={id}><button type="button" onClick={() => (k += 1)}>{id}</button><b>{textOf(k)}</b><i>{children({ k })}</i></p>;
}
export default function Page() {
  let k = $state<string | number>(1);
  let empty = $state<number | undefined>(0);
  let open = $state(false);
  let rows = $state<Item[]>([{ id: 1, mark: 0 }, { id: 2, mark: "a" }]);
  const next = (): void => { k = k === 1 ? "1" : k === "1" ? "" : k === "" ? 0 : k === 0 ? "z" : 1; empty = empty === undefined ? 0 : undefined; rows = rows.map((row) => ({ ...row, mark: typeof row.mark === "number" ? "b" : row.mark === "" ? 0 : "" })); };
  return <main>
    <button type="button" onClick={next}>next</button><button type="button" onClick={() => (open = !open)}>open</button><button type="button" onClick={() => (rows = [...rows, { id: rows.length + 1, mark: 7 }])}>add</button>
    <p id="own"><b>{k}</b><i>{empty ?? ""}</i><u>is {k}!</u></p>
    <Shown id="sent" k={k} empty={empty} />
    {open && <Shown id="side" k={k} empty={empty} />}
    {open ? <p id="branch">{k}</p> : <p id="other">{open ? 1 : "no"}</p>}
    <ul id="rows">{rows.map((row) => <li key={row.id}>{row.mark}</li>)}</ul>
    <ul id="cells">{rows.map((row) => <li key={row.id}><Shown id={"c" + row.id} k={k} /></li>)}</ul>
    <Fill id="made" textOf={(n) => (n % 2 === 1 ? n : "even" + String(k))}>{({ k: n }) => (n === 2 ? "two" : n)}</Fill>
  </main>;
}
`;

export const either = `function Pair({ a, b, fa, fb, tone }: { a: number; b: number; fa?: (n: number) => string; fb?: (n: number) => string; tone?: string }) {
  return <p class={tone}><span class="t">{fa ? fa(a) : a}</span><i class="t">{fb === undefined ? b : fb(b)}</i></p>;
}
export default function Page() {
  let n = $state(1);
  let label = $state("a");
  let on = $state(false);
  $client(() => { addEventListener("given", () => { n += 1; label = label + "!"; }); addEventListener("one", () => { n += 10; }); });
  return <main><Pair a={n} b={n} /><Pair a={1} b={n} fa={(v) => "A" + v} tone={label} /><Pair a={n} b={2} fb={(v) => "B" + v} tone={label} /><Pair a={1} b={2} fa={(v) => "A" + v} fb={(v) => "B" + v} tone={label} />
    {["x", "y"].map((k) => <Pair key={k} a={3} b={n} fa={(v) => k + v} />)}
    {on && <Pair a={4} b={n} fa={(v) => "L" + v} tone={label} />}{on ? <Pair a={n} b={5} fb={(v) => "M" + v} /> : <Pair a={6} b={n} fa={(v) => "N" + v} />}
    <button type="button" class="on" onClick={() => (on = !on)}>on</button><b data-probe={label + n}>x</b></main>;
}
`;

export const both = `function Pair({ a, b, fa }: { a: number; b: number; fa?: (n: number) => string }) {
  let first = $state(b);
  const twice = $derived(b * 2);
  return <p><span class="t" title={String(first)}>{fa ? fa(a) : a}</span><i class="t">{twice}</i></p>;
}
export default function Page() {
  let n = $state(1);
  let on = $state(false);
  $client(() => { addEventListener("given", () => { n += 1; }); addEventListener("one", () => { n += 10; }); });
  return <main><Pair a={5} b={n} fa={(v) => "K" + v} />{on && <Pair a={4} b={n} fa={(v) => "L" + v} />}{on && <Pair a={n} b={n} />}
    <button type="button" class="on" onClick={() => (on = !on)}>on</button><b data-probe={n}>x</b></main>;
}
`;
