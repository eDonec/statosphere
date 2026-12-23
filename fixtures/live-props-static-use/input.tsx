export function Amount({ count, label }: { count: number; label: string }) {
  return (
    <span class="amount" hidden={count === 0} aria-label={label}>
      {count}
    </span>
  );
}

export function Total({ count, note }: { count: number; note: string }) {
  return (
    <p title={note}>
      <Amount count={count * 2} label={note} />
    </p>
  );
}

export function Stepper() {
  let count = $state(1);
  return (
    <div>
      <button type="button" onClick={() => count++}>
        Add
      </button>
      <Total count={count} note="Live" />
    </div>
  );
}

export default function Page() {
  return (
    <main>
      <Amount count={3} label="New" />
      <Amount count={0} label="Old" load="visible" />
      <Total count={4} note="Fixed" />
      <Stepper />
    </main>
  );
}
