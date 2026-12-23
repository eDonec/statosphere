import { countActive } from "../lib/todo";
import { clearCompleted, todos } from "../stores/todos";

export function ClearCompleted() {
  return (
    <button type="button" class="clear-completed" hidden={countActive(todos.items) === todos.items.length} onClick={() => clearCompleted()}>
      Clear completed
    </button>
  );
}
