import { readTodos, writeTodos } from "../lib/storage";
import { filterOf, matches } from "../lib/todo";
import { todos } from "../stores/todos";
import { TodoItem } from "./todo-item";

export function TodoList() {
  const shown = $derived(todos.items.filter((todo) => matches(todo, todos.filter)));

  $client(() => {
    const route = () => {
      todos.filter = filterOf(location.hash);
    };
    todos.items = readTodos();
    route();
    addEventListener("hashchange", route);
  });

  $effect(() => writeTodos(todos.items));

  return (
    <ul class="todo-list">
      {shown.map((todo) => (
        <li key={todo.id} class={{ completed: todo.completed }}>
          <TodoItem todo={todo} />
        </li>
      ))}
    </ul>
  );
}
