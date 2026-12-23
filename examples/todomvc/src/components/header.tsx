import { NewTodo } from "./new-todo";

export function Header() {
  return (
    <header class="header">
      <h1>todos</h1>
      <NewTodo />
    </header>
  );
}
