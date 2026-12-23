import "./notice.css";
import type { Children } from "statosphere";

export function Notice({ label, children }: { label: string; children: Children }) {
  let open = $state(true);
  return (
    <aside class="notice" aria-label={label} hidden={!open}>
      <div>{children}</div>
      <button type="button" onClick={() => (open = false)}>
        Close
      </button>
    </aside>
  );
}
