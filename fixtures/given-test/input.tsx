function Panel({ open, defaultOpen = false, title }: { open?: boolean; defaultOpen?: boolean; title: string }) {
  return (
    <details open={open ?? defaultOpen} data-controlled={open !== undefined} data-start={open === undefined && defaultOpen}>
      <summary>{title}</summary>
    </details>
  );
}

function Controlled() {
  let open = $state(false);
  return (
    <section>
      <button type="button" onClick={() => (open = !open)}>
        Toggle
      </button>
      <Panel open={open} title="held" />
    </section>
  );
}

export default function Page() {
  return (
    <main>
      <Controlled />
      <Panel defaultOpen title="free" />
    </main>
  );
}
