import { Results } from "./results.tsx";

export function Search() {
  let open = $state(false);
  return (
    <section>
      <button onClick={() => (open = !open)}>Search</button>
      <div hidden={!open}><Results /></div>
    </section>
  );
}
