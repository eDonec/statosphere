interface Row {
  id: string;
  note?: string;
}

export function Picker({ start, note, big, rows }: { start?: string; note?: string; big?: boolean | null; rows: Row[] }) {
  let date = $state(start);
  let other = $state<string>();
  let last = $state<string | undefined>(undefined);
  return (
    <div>
      <button type="button" title={date === undefined ? note : date} onClick={() => { date = undefined; other = String(big); }}>
        {date ?? "Pick a date"}
      </button>
      <p>{other ?? "none"}</p>
      <ul>{rows.map((row) => <li key={row.id} onClick={() => (last = row.note)}>{row.id}</li>)}</ul>
      <p>{last === undefined ? "no note" : last}</p>
    </div>
  );
}

export default function Page() {
  return <Picker note="A note" rows={[{ id: "a" }, { id: "b", note: "B" }]} />;
}
