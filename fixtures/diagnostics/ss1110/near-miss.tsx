export function Rows({ rows }: { rows: string[] }) {
  let n = $state(0);
  const item = $ref.all<HTMLLIElement>();
  return (
    <div>
      <ul>{rows.map((row) => <li ref={item}>{row}</li>)}</ul>
      <button onClick={() => { n += 1; console.log(item); }}>{n}</button>
    </div>
  );
}
