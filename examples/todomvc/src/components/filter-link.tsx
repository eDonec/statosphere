import type { Filter } from "../lib/todo";
import { todos } from "../stores/todos";

export function FilterLink({ filter, href, label }: { filter: Filter; href: string; label: string }) {
  return <a href={href} class={{ selected: todos.filter === filter }}>{label}</a>;
}
