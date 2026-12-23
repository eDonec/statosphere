export interface Todo {
  id: number;
  title: string;
  completed: boolean;
}

export type Filter = "all" | "active" | "completed";

export function matches(todo: Todo, filter: Filter): boolean {
  return filter === "all" || todo.completed === (filter === "completed");
}

export function countActive(todos: readonly Todo[]): number {
  return todos.filter(({ completed }) => !completed).length;
}

export function filterOf(hash: string): Filter {
  const name = hash.replace(/^#\/?/, "");
  return name === "active" || name === "completed" ? name : "all";
}
