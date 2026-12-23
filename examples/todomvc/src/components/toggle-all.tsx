import { countActive } from "../lib/todo";
import { completeAll, todos } from "../stores/todos";

export function ToggleAll() {
  return (
    <label class="toggle-all-label">
      <input class="toggle-all" type="checkbox" checked={countActive(todos.items) === 0} onChange={(e) => completeAll(e.currentTarget.checked)} />
      Mark all as complete
    </label>
  );
}
