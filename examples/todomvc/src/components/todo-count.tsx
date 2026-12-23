import { countActive } from "../lib/todo";
import { todos } from "../stores/todos";

export function TodoCount() {
  const active = $derived(countActive(todos.items));
  return (
    <span class="todo-count">
      <strong>{active}</strong> {active === 1 ? "item" : "items"} left
    </span>
  );
}
