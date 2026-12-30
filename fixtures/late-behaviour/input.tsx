import popover from "./popover.client.ts";

function Popup({ open, side }: { open: boolean; side: string }) {
  let first = $state(open);
  return (
    <div>
      <p use={popover.with({ open: first, side })}>What the row holds</p>
    </div>
  );
}

function Rows() {
  let rows = $state([{ id: 1, open: true }]);
  return (
    <section>
      <button type="button" onClick={() => (rows = [...rows, { id: rows.length + 1, open: false }])}>
        Add
      </button>
      <ul>
        {rows.map((row) => (
          <li key={row.id}>
            <Popup open={row.open} side="top" />
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function Page() {
  return <Rows />;
}
