import { Badge } from "./badge";

export function Stepper({ max }: { max: number }) {
  let count = $state(0);
  return (
    <div class="stepper">
      <button type="button" onClick={() => (count = Math.min(count + 1, max))}>
        Add
      </button>
      <Badge count={count} label="Items" />
    </div>
  );
}
