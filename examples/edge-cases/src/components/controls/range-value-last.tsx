export function RangeValueLast() {
  let max = $state(10);
  let level = $state(5);
  return (
    <fieldset class="value-last">
      <legend>Max before value</legend>
      <input type="range" aria-label="Level" max={max} value={level} onInput={(e) => (level = Number(e.currentTarget.value))} />
      <button type="button" onClick={() => { max = 100; level = 80; }}>Grow</button>
      <output>{level}</output>
    </fieldset>
  );
}
