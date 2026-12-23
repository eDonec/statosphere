import type { Children } from "statosphere";
import { todos } from "../stores/todos";

export function WhenTodos({ children }: { children: Children }) {
  return <div hidden={todos.items.length === 0}>{children}</div>;
}
