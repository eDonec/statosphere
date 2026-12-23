import type { Live } from "statosphere";

function Badge({ count, max }: { count: Live<number>; max: number }) {
  return <span title={String(max)}>{count}</span>;
}

function Name({ text }: { text: string }) {
  return <b>{text}</b>;
}

export function Stepper({ max, items }: { max: number; items: { id: string; text: string }[] }) {
  let count = $state(0);
  let rows = $state(items);
  return (
    <div>
      <button onClick={() => (count++, (rows = rows.toReversed()))}>Add</button>
      <Badge count={count} max={max} />
      <ul>
        {rows.map((row) => (
          <li key={row.id}>
            <Name text={`${row.text} ${count}`} />
          </li>
        ))}
      </ul>
    </div>
  );
}
