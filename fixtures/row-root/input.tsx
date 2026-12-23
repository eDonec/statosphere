interface Todo {
  id: number;
  title: string;
}

function Item({ todo }: { todo: Todo }) {
  let editing = $state(false);
  return (
    <li class={{ item: true, editing }}>
      <button type="button" onClick={() => (editing = !editing)}>{todo.title}</button>
    </li>
  );
}

function Name({ todo, strong }: { todo: Todo; strong: boolean }) {
  return <tr class={{ strong }}><td>{todo.title}</td></tr>;
}

export function Todos({ start }: { start: Todo[] }) {
  let todos = $state(start);
  let strong = $state(false);
  return (
    <section>
      <button type="button" onClick={() => { todos = todos.toReversed(); strong = true; }}>Turn</button>
      <ul>{todos.map((todo) => <Item key={todo.id} todo={todo} />)}</ul>
      <table><tbody>{todos.map((todo) => <Name key={todo.id} todo={todo} strong={strong} />)}</tbody></table>
    </section>
  );
}

export function Search({ all }: { all: Todo[] }) {
  let query = $state("");
  return (
    <div>
      <input value={query} onInput={(e) => (query = e.currentTarget.value)} />
      <ul>{all.filter((todo) => todo.title.includes(query)).map((todo) => <Item key={todo.id} todo={todo} />)}</ul>
    </div>
  );
}

const all = [{ id: 1, title: "Buy" }, { id: 2, title: "Sell" }];

export default function Page() {
  return (
    <main>
      <Todos start={all} />
      <Search all={all} />
    </main>
  );
}
