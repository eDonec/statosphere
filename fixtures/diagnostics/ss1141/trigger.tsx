import type { Live } from "statosphere";

export function Badge({ count }: { count: Live<number> }) {
  return (
    <button onClick={() => (count = 0)}>
      <span>{count}</span>
    </button>
  );
}
