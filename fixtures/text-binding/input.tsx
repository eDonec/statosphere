import type { Children } from "statosphere";

function Card({ children }: { children?: Children }) {
  return <div class="card">{children}</div>;
}

export function Clicks({ who }: { who: string }) {
  let count = $state(0);

  return (
    <div class="clicks">
      <output>{count}</output>
      <p>Clicked {count} times by {who}.</p>
      <Card>{count}</Card>
      <button onClick={() => (count += 1)}>+</button>
    </div>
  );
}

export function Picks({ items }: { items: { id: string }[] }) {
  let sel = $state(0);

  return (
    <ul>
      {items.map((item, i) => (
        <li>
          <button onClick={() => (sel = i)}>pick</button> Row {sel === i ? "on" : "off"} of {item.id}: {sel + item.id.length}
        </li>
      ))}
    </ul>
  );
}

export default function Page() {
  return (
    <main>
      <Clicks who="you" />
      <Picks items={[{ id: "a" }, { id: "bc" }]} />
    </main>
  );
}
