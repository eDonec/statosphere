export function Note({ name }: { name: string }) {
  let presses = $state(0);
  const pressed = $derived(presses > 0);
  return (
    <li class={{ note: true, pressed }}>
      <input aria-label={`Note on ${name}`} />
      <button type="button" onClick={() => (presses += 1)}>{`${name} ${presses}`}</button>
    </li>
  );
}
