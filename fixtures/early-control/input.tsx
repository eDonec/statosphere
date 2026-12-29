import type { Children } from "statosphere";

const Choice = $context.live<{ value: string }>();

function Box({ checked, onChange, label }: { checked: boolean; onChange: () => void; label: string }) {
  return <input type="checkbox" aria-label={label} checked={checked} onChange={onChange} />;
}

function Unheard({ value }: { value: string }) {
  return <input value={value} />;
}

function Group({ children }: { children: Children }) {
  let value = $state("a");
  return <fieldset><Choice.Provider value={{ value }}>{children}</Choice.Provider></fieldset>;
}

function Item({ value }: { value: string }) {
  const group = $use(Choice);
  return <input type="radio" name="group" aria-label={value} checked={group.value === value} onChange={() => (group.value = value)} />;
}

function Rows() {
  let list = $state([{ id: 1, on: false }, { id: 2, on: true }]);
  const flip = (id: number) => (list = list.map((row) => (row.id === id ? { ...row, on: !row.on } : row)));
  return <ul>{list.map((row) => <li key={row.id}><input type="checkbox" checked={row.on} onChange={() => flip(row.id)} /></li>)}</ul>;
}

function Form() {
  let on = $state(false);
  let text = $state("");
  return <form><Box label="On" checked={on} onChange={() => (on = !on)} /><Unheard value={text} /><button type="button" onClick={() => (text = "set")}>Set</button></form>;
}

export default () => <main><Form /><Group><Item value="a" /><Item value="b" /></Group><Rows /></main>;
