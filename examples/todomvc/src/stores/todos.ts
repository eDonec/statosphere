import type { Filter, Todo } from "../lib/todo";

export const todos = $store({ items: [] as Todo[], filter: "all" as Filter });

export function addTodo(text: string): void {
  const title = text.trim();
  if (title === "") return;
  const id = todos.items.reduce((highest, todo) => Math.max(highest, todo.id), 0) + 1;
  todos.items = [...todos.items, { id, title, completed: false }];
}

export function removeTodo(id: number): void {
  todos.items = todos.items.filter((todo) => todo.id !== id);
}

export function renameTodo(id: number, text: string): void {
  const title = text.trim();
  if (title === "") removeTodo(id);
  else todos.items = todos.items.map((todo) => (todo.id === id ? { ...todo, title } : todo));
}

export function completeTodo(id: number, completed: boolean): void {
  todos.items = todos.items.map((todo) => (todo.id === id ? { ...todo, completed } : todo));
}

export function completeAll(completed: boolean): void {
  todos.items = todos.items.map((todo) => ({ ...todo, completed }));
}

export function clearCompleted(): void {
  todos.items = todos.items.filter((todo) => !todo.completed);
}
