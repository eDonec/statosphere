import type { Children } from "statosphere";

export function Note({ children }: { children: Children }) {
  let shown = $state("");
  return <button onClick={() => (shown = String(children))}>{shown}</button>;
}
