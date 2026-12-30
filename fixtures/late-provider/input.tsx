import type { Children } from "statosphere";

const Shared = $context<{ start: string }>();

function Part({ value, children }: { value: string; children?: Children }) {
  let start = $state(value);
  let open = $state(false);
  return (
    <Shared.Provider value={{ start }}>
      <p title={open ? "open" : "shut"} onClick={() => (open = !open)}>
        {children}
      </p>
    </Shared.Provider>
  );
}

function Name() {
  const { start } = $use(Shared);
  return <b>{start}</b>;
}

function Rows() {
  let rows = $state([{ id: 1, name: "one" }]);
  return (
    <section>
      <button type="button" onClick={() => (rows = [...rows, { id: rows.length + 1, name: "more" }])}>
        Add
      </button>
      <ul>
        {rows.map((row) => (
          <li key={row.id}>
            <Part value={row.name}>
              <Name />
            </Part>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function Page() {
  return (
    <main>
      <Rows />
      <Part value="still">
        <Name />
      </Part>
    </main>
  );
}
