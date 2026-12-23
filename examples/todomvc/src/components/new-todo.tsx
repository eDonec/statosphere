import { addTodo } from "../stores/todos";

export function NewTodo() {
  let title = $state("");
  return (
    <input
      class="new-todo"
      placeholder="What needs to be done?"
      aria-label="New todo"
      autocomplete="off"
      autofocus
      value={title}
      onInput={(e) => (title = e.currentTarget.value)}
      onKeyDown={(e) => {
        if (e.key !== "Enter") return;
        addTodo(title);
        title = "";
      }}
    />
  );
}
