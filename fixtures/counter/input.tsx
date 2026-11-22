export function Counter({ start = 0, step = 1 }: { start?: number; step?: number }) {
  let count = $state(start);

  return (
    <div class="counter">
      <button aria-label="Decrease" onClick={() => (count -= step)}>-</button>
      <output>{count}</output>
      <button aria-label="Increase" onClick={() => (count += step)}>+</button>
    </div>
  );
}

export default function Page() {
  return <Counter start={5} />;
}
