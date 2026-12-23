import type { Todo } from "../lib/todo";
import { completeTodo, removeTodo, renameTodo } from "../stores/todos";

export function TodoItem({ todo }: { todo: Todo }) {
  let editing = $state(false);
  let draft = $state("");

  function edit(label: HTMLElement) {
    const field = label.closest("li")?.querySelector<HTMLInputElement>(".edit");
    draft = todo.title;
    editing = true;
    queueMicrotask(() => field?.focus());
  }

  function save() {
    if (!editing) return;
    editing = false;
    renameTodo(todo.id, draft);
  }

  return (
    <li class={{ completed: todo.completed, editing }}>
      <div class="view">
        <input
          class="toggle"
          type="checkbox"
          aria-label={`Completed: ${todo.title}`}
          checked={todo.completed}
          onChange={(e) => completeTodo(todo.id, e.currentTarget.checked)}
        />
        <label onDblClick={(e) => edit(e.currentTarget)}>{todo.title}</label>
        <button type="button" class="destroy" aria-label={`Delete ${todo.title}`} onClick={() => removeTodo(todo.id)}></button>
      </div>
      <input
        class="edit"
        aria-label="Title"
        value={draft}
        onInput={(e) => (draft = e.currentTarget.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") save();
          if (e.key === "Escape") editing = false;
        }}
        onBlur={save}
      />
    </li>
  );
}
