import type { Children } from "statosphere";

export function Results({ children }: { children: Children }) {
  let open = $state(false);
  return (
    <section>
      <button onClick={() => (open = !open)}>Results</button>
      <div hidden={!open}>{children}</div>
    </section>
  );
}
