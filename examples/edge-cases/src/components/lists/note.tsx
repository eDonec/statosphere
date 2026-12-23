export function Note({ name }: { name: string }) {
  let presses = $state(0);
  return (
    <div class="note">
      <input aria-label={`Note on ${name}`} />
      <button type="button" onClick={() => (presses += 1)}>{`${name} ${presses}`}</button>
    </div>
  );
}
