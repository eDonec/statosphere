import type { Live } from "statosphere";

export function Badge({ count, label }: { count: Live<number>; label: string }) {
  return (
    <span class="badge" hidden={count === 0} aria-label={label}>
      {count}
    </span>
  );
}

export default function Page() {
  return (
    <main>
      <Badge count={3} label="New" />
      <Badge count={0} label="Old" load="visible" />
    </main>
  );
}
