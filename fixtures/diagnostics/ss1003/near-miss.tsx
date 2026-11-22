import type { Children } from "statosphere";

export function Note({ children }: { children: Children }) {
  let shown = $state("");
  return (
    <div>
      <button onClick={() => (shown = "seen")}>{shown}</button>
      {children}
    </div>
  );
}
