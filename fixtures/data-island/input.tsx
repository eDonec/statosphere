export function Note({ text }: { text: string }) {
  let copied = $state(false);
  return (
    <p>
      <button type="button" disabled={copied} onClick={() => { copied = text !== ""; }}>Copy</button>
    </p>
  );
}

export function Meter({ value }: { value: number }) {
  let shown = $state(false);
  return <button type="button" onClick={() => (shown = value > 1)} aria-pressed={shown}>Show</button>;
}

export function Picker({ names }: { names: string[] }) {
  let picked = $state("b");
  return (
    <select value={picked} onChange={(e) => (picked = e.currentTarget.value)}>
      {names.filter((name) => name <= picked).map((name) => <option key={name}>{name}</option>)}
    </select>
  );
}

export default function Page() {
  return (
    <main>
      <Note text="A <short> text" />
      <Note text={`<b>${"long ".repeat(500)}</b>`} />
      <Meter value={2} />
      <Picker names={["a", "b", "c"]} />
    </main>
  );
}
