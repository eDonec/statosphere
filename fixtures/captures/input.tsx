const prefix = "#";
const unused = "only the build reads this";

interface Row { label: string; count: number }

export function Captures({ p, user, whole, items, extra, start }: {
  p: { name: string };
  user: { name: string };
  whole: { a: number };
  items: Row[];
  extra: { note: string } | null;
  start: string;
}) {
  let msg = $state(start);
  let count = $state(0);

  return (
    <div class="captures">
      <p>{unused}</p>
      <button onClick={() => (msg = prefix + p.name)}>name</button>
      <button onClick={() => (msg = user.name.toUpperCase())}>upper</button>
      <button onClick={() => (msg = String(whole.a) + JSON.stringify(whole))}>whole</button>
      <button onClick={() => (msg = String((count += 1)))}>count</button>
      {extra && <button onClick={() => (msg = extra.note)}>note</button>}
      <ul>
        {items.map((item, i) => (
          <li>
            <button onClick={() => (msg = item.label)}>s</button>
            <button onClick={() => (msg = String(item.count))}>n</button>
            <button onClick={() => (msg = `${i}: ${item.label} ${item.count}`)}>j</button>
          </li>
        ))}
      </ul>
      <output>{msg}</output>
    </div>
  );
}

export default function Page() {
  return (
    <Captures
      p={{ name: "Ada" }}
      user={{ name: "ada" }}
      whole={{ a: 1 }}
      items={[{ label: "x", count: 1 }, { label: "y & z", count: 2 }]}
      extra={null}
      start="ready"
    />
  );
}
