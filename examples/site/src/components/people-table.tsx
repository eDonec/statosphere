export interface Person {
  id: number;
  name: string;
  team: string;
  joined: string;
}

const columns = ["name", "team", "joined"] as const;
const size = 5;

export function PeopleTable({ people }: { people: Person[] }) {
  let query = $state("");
  let by = $state<(typeof columns)[number]>("name");
  let down = $state(false);
  let from = $state(0);
  const shown = $derived(
    people
      .filter((person) => person.name.toLowerCase().includes(query.toLowerCase()))
      .toSorted((a, b) => (down ? -1 : 1) * a[by].localeCompare(b[by])),
  );
  const rows = $derived(shown.slice(from, from + size));

  return (
    <div class="people">
      <label class="people-search">
        Search by name
        <input
          type="search"
          value={query}
          onInput={(event) => {
            query = event.currentTarget.value;
            from = 0;
          }}
        />
      </label>
      <table>
        <thead>
          <tr>
            {columns.map((column) => (
              <th scope="col" aria-sort={by !== column ? "none" : down ? "descending" : "ascending"}>
                <button
                  type="button"
                  onClick={() => {
                    down = by === column && !down;
                    by = column;
                  }}
                >
                  {column}
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((person) => (
            <tr key={person.id}>
              <th scope="row">{person.name}</th>
              <td>{person.team}</td>
              <td>{person.joined}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p class="people-pages">
        <button type="button" disabled={!from} onClick={() => (from -= size)}>Previous</button>
        <output>{shown.length} of {people.length} people</output>
        <button type="button" disabled={from + size >= shown.length} onClick={() => (from += size)}>Next</button>
      </p>
    </div>
  );
}
