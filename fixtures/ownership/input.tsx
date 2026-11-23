import type { Children } from "statosphere";

function Label({ text }: { text: string }) {
  return <i>{text}</i>;
}

export function Panel({ title, children }: { title: string; children?: Children }) {
  let open = $state(true);

  return (
    <section class="panel">
      <button aria-expanded={open} onClick={() => (open = !open)}>{title}</button>
      <div hidden={!open}>{children}</div>
    </section>
  );
}

export function Badge() {
  let n = $state(0);

  return (
    <p class="badge">
      <Label text="clicks" />
      <button onClick={() => (n += 1)}>{n}</button>
    </p>
  );
}

export function Tally() {
  let count = $state(0);

  return (
    <div class="tally">
      <Panel title="Tally">
        <button onClick={() => (count += 1)}>Add</button>
        <button onClick={() => (count = 0)}>Reset</button>
        <output>{count}</output>
      </Panel>
    </div>
  );
}

export default function Page() {
  return (
    <main>
      <Panel title="Outer">
        <Panel title="Inner">Inner text</Panel>
      </Panel>
      <Badge />
      <Tally />
    </main>
  );
}
