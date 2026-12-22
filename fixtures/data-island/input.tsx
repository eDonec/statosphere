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

export default function Page() {
  return (
    <main>
      <Note text="A <short> text" />
      <Note text={`<b>${"long ".repeat(500)}</b>`} />
      <Meter value={2} />
    </main>
  );
}
