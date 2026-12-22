interface Person {
  id: number;
  name: string;
  team: string;
  retired: boolean;
}

const COLOURS = ["red", "green", "blue"];

export function People({ people }: { people: Person[] }) {
  let query = $state("");
  let by = $state<"name" | "team">("name");
  let page = $state(0);
  const current = $derived(people.filter((p) => !p.retired));
  const shown = $derived(current.filter((p) => p.name.toLowerCase().includes(query)).toSorted((a, b) => a[by].localeCompare(b[by])));
  const rows = $derived(shown.slice(page * 2, page * 2 + 2));
  return (
    <section>
      <input type="search" value={query} onInput={(e) => { query = e.currentTarget.value; page = 0; }} />
      <button type="button" onClick={() => (by = "team")}>By team</button>
      <table>
        <tbody>
          <tr><th>Name</th></tr>
          {rows.map((p, i) => (
            <tr key={p.id} class={{ core: by === "team" && p.team === "Core" }} onClick={() => (page = i)}>
              <td>{p.name}</td>
            </tr>
          ))}
          <tr><td>End</td></tr>
        </tbody>
      </table>
      <p>{shown.length} people</p>
      <button type="button" disabled={(page + 1) * 2 >= shown.length} onClick={() => (page += 1)}>Next</button>
    </section>
  );
}

export function Rows({ people }: { people: Person[] }) {
  let down = $state(false);
  return (
    <table onClick={() => (down = !down)}>
      {people.toSorted((a, b) => (down ? b.id - a.id : a.id - b.id)).map(({ id, name }) => {
        const label = `${id}. ${name}`;
        return <tr key={id}><td>{label}</td></tr>;
      })}
    </table>
  );
}

export function Colours() {
  let open = $state(false);
  let last = $state(false);
  return (
    <div>
      <button type="button" onClick={() => (open = !open)}>Open</button>
      <button type="button" onClick={() => (last = !last)}>Last</button>
      {open && <ul>{COLOURS.slice(last ? 1 : 0).map((colour) => <li key={colour}>{colour}</li>)}</ul>}
    </div>
  );
}

export function Edits({ people }: { people: Person[] }) {
  let down = $state(false);
  let edits = $state(0);
  return (
    <form>
      <ul>
        {people.toSorted((a, b) => (down ? b.id - a.id : a.id - b.id)).map((p) => (
          <li key={p.id}><input name={p.name} onBlur={() => (edits += 1)} onKeyDown={() => (down = !down)} /></li>
        ))}
      </ul>
      <output>{edits}</output>
    </form>
  );
}

const LEVELS = [{ name: "low" }, { name: "mid" }, { name: "high" }];

export function Levels({ data }: { data: { tags: string[] } | null }) {
  let from = $state(1);
  return (
    <aside>
      <ol onClick={() => (from += 1)}>{LEVELS.filter((level) => LEVELS.indexOf(level) >= from).map((level) => <li key={level.name}>{level.name}</li>)}</ol>
      <ul>{data?.tags.slice(from).map((tag) => <li key={tag}>{tag}</li>)}</ul>
      <output>{from}</output>
    </aside>
  );
}

const people: Person[] = [
  { id: 1, name: "Zoe", team: "Core", retired: false },
  { id: 2, name: "Adam </script>", team: "Web", retired: false },
  { id: 3, name: "Mia", team: "Core", retired: true },
  { id: 4, name: "Ben", team: "Core", retired: false },
];

export default function Page() {
  return (
    <main>
      <People people={people} />
      <Rows people={people} />
      <Colours />
      <Edits people={people} />
      <Levels data={null} />
    </main>
  );
}
