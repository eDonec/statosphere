import type { Live } from "statosphere";

export function Badge({ count, label }: { count: Live<number>; label: string }) {
  return (
    <span class="badge" hidden={count === 0} aria-label={label}>
      {count}
    </span>
  );
}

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

export function Meter(props: { value: Live<number>; unit: Live<string> }) {
  let open = $state(false);
  $effect(() => {
    document.title = `${props.value}${props.unit}`;
  });
  return (
    <div>
      <button type="button" onClick={() => (open = !open)}>
        {props.value}
      </button>
      {open ? <b>{props.value * 2}</b> : null}
    </div>
  );
}

export function Meters() {
  let size = $state(1);
  return (
    <section>
      <button type="button" onClick={() => size++}>
        More
      </button>
      {["a", "b"].map((name) => (
        <Meter value={size + name.length} unit="px" />
      ))}
    </section>
  );
}

export default function Page() {
  return (
    <main>
      <Stepper max={3} />
      <Meters />
    </main>
  );
}
