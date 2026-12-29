export const rows = `import type { JSX } from "statosphere";

type Todo = { id: number; title: string; done: boolean };
const todos: Todo[] = [{ id: 1, title: "one", done: false }, { id: 2, title: "two", done: true }, { id: 3, title: "three", done: false }];

export function Active() {
  let all = $state(todos);
  let only = $state(true);
  const shown = $derived(all.filter((todo) => !only || !todo.done));
  const toggle = (id: number) => (all = all.map((todo) => (todo.id === id ? { ...todo, done: !todo.done } : todo)));
  return (
    <section>
      <ul>{shown.map((todo) => <li key={todo.id}><input type="checkbox" aria-label={\`Active \${todo.title}\`} checked={todo.done} onChange={() => toggle(todo.id)} /></li>)}</ul>
      <button type="button" onClick={() => (only = !only)}>Every one</button>
      <p class="active">{all.map(({ done }) => \`\${done}\`).join("|")}</p>
    </section>
  );
}

function Tick({ on, onTick }: { on: boolean; onTick: () => void }) {
  return <input type="checkbox" aria-label="Closes" checked={on} onChange={() => onTick()} />;
}

export function Gate() {
  let open = $state(true);
  let calls = $state(0);
  return <section>{open && <Tick on={!open} onTick={() => { calls++; open = false; }} />}<p class="gate">{calls}</p></section>;
}

export function Amounts() {
  let list = $state([{ id: 1, amount: 1, text: "hello" }, { id: 2, amount: 2, text: "there" }]);
  const change = (id: number, part: { amount?: number; text?: string }) => (list = list.map((row) => (row.id === id ? { ...row, ...part } : row)));
  return (
    <section>
      <ul>
        {list.map((row) => (
          <li key={row.id}>
            <input type="number" step="any" aria-label={\`Amount \${row.id}\`} value={row.amount} onInput={(event) => change(row.id, { amount: +event.currentTarget.value })} />
            <input aria-label={\`Text \${row.id}\`} value={row.text} onInput={(event) => change(row.id, { text: event.currentTarget.value })} />
          </li>
        ))}
      </ul>
      <p class="amounts">{list.map(({ amount, text }) => \`\${amount} \${text}\`).join("|")}</p>
    </section>
  );
}

export function Texts() {
  let list = $state([{ id: 1, text: "a" }, { id: 2, text: "b" }, { id: 3, text: "c" }]);
  const change = (id: number, text: string) => (list = list.map((row) => (row.id === id ? { ...row, text } : row)));
  return (
    <section>
      <ul>{list.map((row) => <li key={row.id}><input aria-label={\`Plain \${row.id}\`} value={row.text} onInput={(event) => change(row.id, event.currentTarget.value)} /></li>)}</ul>
      <ol>{list.map((row) => <li key={row.id}><input name={\`text-\${row.id}\`} aria-label={\`Named \${row.id}\`} value={row.text} onInput={(event) => change(row.id, event.currentTarget.value)} /></li>)}</ol>
      <button type="button" onClick={() => (list = list.slice(1))}>Drop a text</button>
      <p class="texts">{list.map(({ id, text }) => \`\${id}\${text}\`).join("|")}</p>
    </section>
  );
}

function Commit({ value, onChange, label }: { value: string; onChange: JSX.IntrinsicElements["input"]["onChange"]; label: string }) {
  return <input aria-label={label} value={value} onChange={onChange} />;
}

export function Commits() {
  let text = $state("");
  let calls = $state(0);
  let list = $state([{ id: 1, text: "row" }]);
  return (
    <section>
      <Commit label="Commit" value={text} onChange={(event) => { calls++; text = event.currentTarget.value; }} />
      <ul>{list.map((row) => <li key={row.id}><input aria-label="Commit in a row" value={row.text} onChange={(event) => { const { value } = event.currentTarget; calls++; list = list.map((each) => ({ ...each, text: value })); }} /></li>)}</ul>
      <p class="commits">{\`\${text}|\${list.map((row) => row.text).join()}|\${calls}\`}</p>
    </section>
  );
}
`;

export const parts = `import { saved } from "./saved.ts";

function Field({ value, onInput, label, name }: { value: string; onInput: (text: string) => void; label: string; name?: string }) {
  return <input aria-label={label} name={name} value={value} onInput={(event) => onInput(event.currentTarget.value)} />;
}

function Check({ checked, onTick, label }: { checked: boolean; onTick: () => void; label: string }) {
  return <input type="checkbox" aria-label={label} checked={checked} onChange={() => onTick()} />;
}

export function Tasks() {
  let list = $state([{ id: 1, text: "a", done: false }, { id: 2, text: "b", done: false }, { id: 3, text: "c", done: false }]);
  let calls = $state(0);
  const change = (id: number, part: { text?: string; done?: boolean }) => { calls++; list = list.map((row) => (row.id === id ? { ...row, ...part } : row)); };
  return (
    <section>
      <ul>{list.map((row) => <li key={row.id}><Field label={\`Task \${row.id}\`} value={row.text} onInput={(text) => change(row.id, { text })} /><Check label={\`Done \${row.id}\`} checked={row.done} onTick={() => change(row.id, { done: !row.done })} /></li>)}</ul>
      <button type="button" onClick={() => (list = list.slice(1))}>Drop a task</button>
      <p class="tasks">{\`\${list.map(({ id, text, done }) => \`\${id}\${text}\${done ? "+" : ""}\`).join("|")} \${calls}\`}</p>
    </section>
  );
}

export function Named() {
  let list = $state([{ id: 1, text: "a" }, { id: 2, text: "b" }]);
  return <section><ul>{list.map((row) => <li key={row.id}><Field label={\`Own \${row.id}\`} name={row.id === 1 ? "description" : "own-2"} value={row.text} onInput={(text) => (list = list.map((one) => (one.id === row.id ? { ...one, text } : one)))} /></li>)}</ul><p class="named">{list.map(({ text }) => text).join()}</p></section>;
}

export function Holder() {
  let calls = $state(0);
  return <section><h2>Holder</h2><Field load="eager" label="Held" value={saved.text} onInput={(text) => { calls++; saved.text = text; }} /><p class="held">{\`\${saved.text} \${calls}\`}</p></section>;
}

export function Count() {
  let count = $state(1);
  return <section><input aria-label="Count" value={count} onInput={(event) => (count = Number.parseFloat(event.currentTarget.value))} /><input aria-label="Again" value={Math.round(count)} onInput={(event) => (count = Number.parseFloat(event.currentTarget.value))} /><p class="count">{count}</p></section>;
}
`;

export const stored = `import { saved } from "./saved.ts";

function Radio({ checked, onChange, label }: { checked: boolean; onChange: () => void; label: string }) {
  return <input type="radio" name="plan" aria-label={label} checked={checked} onChange={onChange} />;
}

export function Plans() {
  return <section><Radio label="free" checked={saved.plan === "free"} onChange={() => (saved.plan = "free")} /><Radio label="pro" checked={saved.plan === "pro"} onChange={() => (saved.plan = "pro")} /><Radio label="team" checked={saved.plan === "team"} onChange={() => (saved.plan = "team")} /><p class="plan">{saved.plan}</p></section>;
}

export function Sizes() {
  return <section>{saved.sizes.map((size) => <label key={size}><input type="radio" name="size" aria-label={size} checked={saved.size === size} onChange={() => (saved.size = size)} /></label>)}<p class="size">{saved.size}</p></section>;
}

export function Notes() {
  return <section><ul>{saved.notes.map((note) => <li key={note.id}><input aria-label={\`Note \${note.id}\`} value={note.text} onInput={(event) => { const { value } = event.currentTarget; saved.notes = saved.notes.map((each) => (each.id === note.id ? { ...each, text: value } : each)); }} /></li>)}</ul><button type="button" onClick={() => (saved.notes = saved.notes.slice(1))}>Drop the first</button><p class="notes">{saved.notes.map(({ id, text }) => \`\${id}\${text}\`).join("|")}</p></section>;
}
`;

export const saved = `export const saved = $store({ text: "", plan: "free", size: "s", sizes: ["s", "m", "l"], notes: [{ id: 1, text: "a" }, { id: 2, text: "b" }, { id: 3, text: "c" }] }, { persist: "local", key: "saved", version: 1 });\n`;

export const page = `import { Head } from "statosphere";
import { Active, Amounts, Commits, Gate, Texts } from "../components/rows.tsx";
import { Count, Named, Tasks } from "../components/parts.tsx";
import { Notes, Plans, Sizes } from "../components/stored.tsx";

export default () => <main><Head><meta name="description" content="Rows" /></Head><Tasks /><Named /><Count /><Active /><Gate /><Amounts /><Commits /><Texts /><Plans /><Sizes /><Notes /><img src="/late.svg" alt="" /><a href="/other/">Other</a></main>;
`;

export const held = `import { Holder } from "../components/parts.tsx";

export default () => <main><Holder load={{ media: "(min-width: 1500px)" }} /></main>;
`;
