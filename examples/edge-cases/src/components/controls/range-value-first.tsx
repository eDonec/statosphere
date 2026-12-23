export function RangeValueFirst() {
  let max = $state(10);
  let level = $state(5);
  return (
    <fieldset class="value-first">
      <legend>Value before max</legend>
      <input type="range" aria-label="Level" value={level} max={max} onInput={(e) => (level = Number(e.currentTarget.value))} />
      <button type="button" onClick={() => { max = 100; level = 80; }}>Grow</button>
      <output>{level}</output>
    </fieldset>
  );
}
