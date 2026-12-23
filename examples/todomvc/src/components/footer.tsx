import { ClearCompleted } from "./clear-completed";
import { Filters } from "./filters";
import { TodoCount } from "./todo-count";

export function Footer() {
  return (
    <footer class="footer">
      <TodoCount />
      <Filters />
      <ClearCompleted />
    </footer>
  );
}
