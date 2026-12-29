function Bar({ value, style }: { value: number; style?: { [name: string]: string | number } }) {
  let width = $state(value);
  return (
    <div style={{ width: `${width}%`, "--least": 0, ...style, "--value": width }}>
      <button type="button" onClick={() => (width += 1)}>
        {width}
      </button>
    </div>
  );
}

export default function Page() {
  const look = { color: "red" };
  let rows = $state([{ id: 1, wide: true }]);
  return (
    <section>
      <Bar value={2} style={{ width: "50%", color: "red" }} />
      <button type="button" onClick={() => (rows = [...rows, { id: rows.length + 1, wide: false }])}>
        Add
      </button>
      <ul>
        {rows.map((row) => (
          <li key={row.id} style={{ width: row.wide ? "100%" : undefined, ...look, "--row": row.id }}>
            {row.id}
          </li>
        ))}
      </ul>
    </section>
  );
}
