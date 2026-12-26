import type { Slot } from "../render-blocks";
import "./split.css";

const Empty: Slot = () => <div></div>;

export function Split({ start: Start = Empty, end: End = Empty }: { start?: Slot; end?: Slot }) {
  return (
    <div class="split">
      <Start class="split-start" />
      <End class="split-end" />
    </div>
  );
}
