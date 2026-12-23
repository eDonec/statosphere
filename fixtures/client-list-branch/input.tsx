interface Task {
  id: string;
  name: string;
  note: string | null;
  done: boolean;
}

const TASKS: Task[] = [
  { id: "a", name: "Wash & dry", note: "Use <cold> water", done: false },
  { id: "b", name: "Fold", note: null, done: true },
];

export function Tasks({ tasks, label }: { tasks: Task[]; label: string }) {
  let all = $state(tasks);
  let picked = $state("a");
  return (
    <ul>
      {all.map((t, i) => (
        <li key={t.id}>
          <span>{t.name}</span>
          {t.note && (
            <p title={t.note}>
              {picked === t.id && <b class="picked">{i + 1}</b>}
              {label}
            </p>
          )}
          {t.done ? <em>Done</em> : <button type="button" onClick={() => (picked = t.id)}>Pick {t.name}</button>}
          {picked === "" && <i>none</i>}
          <button type="button" onClick={() => (all = all.map((other) => (other.id === t.id ? { ...other, done: !other.done } : other)))}>Turn</button>
        </li>
      ))}
    </ul>
  );
}

export function Views({ tasks }: { tasks: Task[] }) {
  let all = $state(tasks);
  let open = $state(false);
  let wide = $state(true);
  return (
    <section>
      <button type="button" onClick={() => (open = !open)}>Open</button>
      <button type="button" onClick={() => (wide = !wide)}>Wide</button>
      <button type="button" onClick={() => (all = all.slice(1))}>Drop</button>
      {open && <ol>{all.map((t) => <li key={t.id}>{t.name}</li>)}</ol>}
      {wide ? <div>{all.map((t) => <p key={t.id}>{t.name}</p>)}</div> : <ul>{all.map((t) => <li key={t.id}>{t.done && <s>{t.name}</s>}</li>)}</ul>}
    </section>
  );
}

export default function Page() {
  return (
    <main>
      <Tasks tasks={TASKS} label="note" />
      <Views tasks={TASKS} />
    </main>
  );
}
