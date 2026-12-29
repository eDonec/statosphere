# Coming from React

What stands in the place of each React habit.

| In React | In StatoSphere |
| --- | --- |
| `const [n, setN] = useState(0)` | `let n = $state(0)`, then `n = 1` or `n += 1` |
| `setItems([...items, x])` | `items = [...items, x]` |
| `useMemo(() => f(n), [n])` | `const x = $derived(f(n))` |
| `useCallback(fn, deps)` | A plain function in the component |
| `useEffect(fn, [n])` | `$effect(fn)`. What it reads is found by the compiler |
| `useEffect(fn, [])` | `$effect(fn)` when it has a cleanup, `$client(fn)` when it has none |
| `useRef<HTMLInputElement>(null)`, `ref.current` | `const input = $ref<HTMLInputElement>()`, `input.focus()` |
| `useId()` | `$id()` |
| `createContext`, `useContext` | `$context`, `$use`: values of the build. `$context.live`: shared state |
| `useReducer`, Redux, Zustand | `$store` in a module, or `$context.live` |
| `useQuery`, fetch in an effect | `$resource`, or `await` in an `async` component for data of the build |
| `className`, `htmlFor`, `tabIndex` | `class`, `for`, `tabindex` |
| `style={{ fontSize: 12 }}` | `style={{ "font-size": "12px" }}`. Camel case is `SS1900` |
| `onChange` on a text input | `onInput`. `onChange` is the browser's: it fires when the field is left |
| `onDoubleClick` | `onDblClick` |
| `dangerouslySetInnerHTML` | `{raw(html)}` with `raw` from `statosphere`, at build time only |
| `children` as a function or a string | The same: `<Value>{(n) => …}</Value>`, called by the build |
| `asChild`, `cloneElement`, `useRender` | `<Slot of={render}>`: `stato guide components` |
| `<Link to="/about">` | `<a href="/about/">` |
| `React.memo`, `forwardRef`, `StrictMode`, portals | Nothing. They are not needed |
| `lazy(() => import(…))` | `<Chart load="visible" />` |
| `<Suspense>` | An `async` component, awaited by the build |
| `getStaticPaths`, `generateStaticParams` | `export const paths` in the page file |

## One component, both ways

```tsx
interface Task {
  id: number;
  title: string;
  done: boolean;
}

export function Tasks({ first }: { first: Task[] }) {
  let tasks = $state(first);
  let title = $state("");
  const open = $derived(tasks.filter((task) => !task.done).length);

  function add(event: SubmitEvent) {
    event.preventDefault();
    if (title.trim() === "") return;
    tasks = [...tasks, { id: Date.now(), title, done: false }];
    title = "";
  }

  function toggle(id: number) {
    tasks = tasks.map((task) => (task.id === id ? { ...task, done: !task.done } : task));
  }

  return (
    <section>
      <h2>{open} open</h2>
      <form onSubmit={add}>
        <input aria-label="New task" value={title} onInput={(event) => (title = event.currentTarget.value)} />
        <button>Add</button>
      </form>
      <ul>
        {tasks.map((task) => (
          <li key={task.id}>
            <label>
              <input type="checkbox" checked={task.done} onChange={() => toggle(task.id)} />
              <span>{task.title}</span>
            </label>
          </li>
        ))}
      </ul>
    </section>
  );
}
```

## What works another way

- The body does not run again when state changes. `console.log(n)` in the body, `if (n > 3)` or `const big = n > 3` are errors, because they would run once, at build time. Use `$derived`, an effect or the JSX.
- One `return`. Write `{ready ? <A /> : <B />}` in the JSX, not two `return`s.
- Reading state right after you assign it gives the new value.
- Several assignments in one handler write to the page once.
- A component that is hidden by a condition keeps its state and pauses its effects.
- There are no custom hooks: a rune belongs in a component body. Share code as plain functions, state as a store, and markup as components.
- There is no client-side router. A link loads the next page.
- React packages do not run here. For a widget that works on a DOM element, write a behaviour: `npx statosphere guide effects`.
