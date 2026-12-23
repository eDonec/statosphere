import type { Live } from "statosphere";

export function Badge({ count }: { count: Live<number> }) {
  let hidden = $state(false);
  return (
    <button hidden={hidden} onClick={() => (hidden = count > 0)}>
      <span>{count}</span>
    </button>
  );
}
