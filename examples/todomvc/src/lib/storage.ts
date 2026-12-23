import type { Todo } from "./todo";

const storageKey = "todos-stato";

function isTodo(value: unknown): value is Todo {
  if (typeof value !== "object" || value === null) return false;
  const { id, title, completed } = value as Partial<Record<keyof Todo, unknown>>;
  return typeof id === "number" && typeof title === "string" && typeof completed === "boolean";
}

export function readTodos(): Todo[] {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(storageKey) ?? "[]");
    return Array.isArray(stored) ? stored.filter(isTodo) : [];
  } catch {
    return [];
  }
}

export function writeTodos(todos: readonly Todo[]): void {
  try {
    localStorage.setItem(storageKey, JSON.stringify(todos));
  } catch {}
}
