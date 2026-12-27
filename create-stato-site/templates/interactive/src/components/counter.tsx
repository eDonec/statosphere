import "./counter.css";

export function Counter({ start }: { start: number }) {
  let count = $state(start);

  return (
    <div class="panel">
      <h3 class="card-title">Counter</h3>
      <p class="card-text">State is a variable. Assign to it and the page follows.</p>
      <p class="stepper">
        <button class="button" type="button" aria-label="Take one away" disabled={count === 0} onClick={() => (count -= 1)}>-</button>
        <output class="live">{count}</output>
        <button class="button" type="button" aria-label="Add one" onClick={() => (count += 1)}>+</button>
      </p>
    </div>
  );
}
