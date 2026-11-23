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

export default function Page() {
  return <Clicks who="you" />;
}
