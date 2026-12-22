import { Hint } from "./hint.tsx";

export function Panel() {
  let open = $state(false);
  return (
    <section>
      <button onClick={() => (open = !open)}>Help</button>
      {open && <Hint />}
    </section>
  );
}
