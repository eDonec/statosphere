import type { Children } from "statosphere";

function Panel({ open, label, onToggle, children }: { open: boolean; label: string; onToggle: () => void; children: Children }) {
  let hits = $state(0);
  return (
    <section class="panel" aria-expanded={open}>
      <button onClick={() => { hits += 1; onToggle(); }}>{label}</button>
      <output>{hits}</output>
      {children}
    </section>
  );
}

function Plain({ label }: { label: string }) {
  return <p>{label}</p>;
}

export function Drawer({ start, label }: { start: boolean; label: string }) {
  let open = $state(start);
  return (
    <Panel open={open} label={label} onToggle={() => (open = !open)}>
      <em hidden={!open}>Inside</em>
    </Panel>
  );
}

export function Watched({ label }: { label: string }) {
  $client(() => {
    addEventListener("resize", () => console.log(label));
  });
  return <Plain label={label} />;
}

export default function Page() {
  return (
    <main>
      <Drawer start={false} label="More" load="visible" />
      <Watched label="Plain" />
    </main>
  );
}
