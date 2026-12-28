# Lists

Lists of the build, lists that filter and sort, and lists that grow and shrink in the browser.

Every list is a `.map()` in JSX. What it starts from decides what the browser gets.

| The array is | What happens | Rules |
| --- | --- | --- |
| Data of the build, no state in the chain | Plain HTML, no script | None |
| Data of the build, then `.filter()`, `.toSorted()`, `.toReversed()`, `.slice()` that read state | Every row is in the HTML. The browser hides, shows and moves rows | One element or component per row, a `key` |
| State, a prop that follows state, a store field, a resource, or a `$derived` that computes an array from them in any way | The browser makes and removes rows | The same, and the row must run in the browser |

`key` is a string or a number that is unique in the list: `key={item.id}`. Not the index when rows move.

## Filter, sort and page data of the build

```tsx
interface Film {
  slug: string;
  title: string;
  year: number;
}

export function Films({ films }: { films: Film[] }) {
  let query = $state("");
  let by = $state<"title" | "year">("title");
  let page = $state(0);
  const found = $derived(
    films
      .filter((film) => film.title.toLowerCase().includes(query.toLowerCase()))
      .toSorted((a, b) => (a[by] < b[by] ? -1 : a[by] > b[by] ? 1 : 0)),
  );
  const shown = $derived(found.slice(page * 10, page * 10 + 10));

  function search(text: string) {
    query = text;
    page = 0;
  }

  return (
    <section>
      <input aria-label="Find a film" value={query} onInput={(event) => search(event.currentTarget.value)} />
      <button type="button" aria-pressed={by === "year"} onClick={() => (by = by === "year" ? "title" : "year")}>By year</button>
      <output>{found.length} of {films.length}</output>
      <ul>
        {shown.map((film) => (
          <li key={film.slug}>
            <a href={`/films/${film.slug}/`}>{film.title}</a>
          </li>
        ))}
      </ul>
      <p hidden={found.length > 0}>No film has that name.</p>
      <button type="button" disabled={(page + 1) * 10 >= found.length} onClick={() => (page += 1)}>Next</button>
    </section>
  );
}
```

- Write the chain inline or in a `$derived`, from the array to `.map()`. `.sort()` and `.reverse()` change the array and are `SS1102`. With anything else in it, such as `.map()`, `.flatMap()` or a function of yours, name the list and the browser makes the rows, by the rules of the next section: `const rows = $derived(search(films, query));` and `{rows.map(…)}`.
- The callback may name values before its `return`: `const day = days[i]!;`, state or not. In a handler such a name keeps the value it had when the event came. This holds for lists of the build and not for rows the browser makes.
- What a row shows comes from the build, so it may be anything, such as a static component. A row may also have handlers and read state.
- The row must not set `hidden`.
- Good for hundreds of rows. Past 2000 the build warns.

## Rows held in state

```tsx
interface Line {
  id: number;
  name: string;
  count: number;
}

function Row({ line }: { line: Line }) {
  let open = $state(false);

  return (
    <li>
      <button type="button" aria-expanded={open} onClick={() => (open = !open)}>{line.name}</button>
      <small hidden={!open}>{`Number ${line.id}`}</small>
    </li>
  );
}

export function Basket({ first }: { first: Line[] }) {
  let lines = $state(first);
  let next = $state(first.length + 1);

  function change(id: number, by: number) {
    lines = lines.map((line) => (line.id === id ? { ...line, count: line.count + by } : line)).filter((line) => line.count > 0);
  }

  function add() {
    lines = [...lines, { id: next, name: `Item ${next}`, count: 1 }];
    next += 1;
  }

  return (
    <section>
      <ul>
        {lines.map((line) => (
          <li key={line.id} class={{ many: line.count > 5 }}>
            <span>{line.name}</span>
            <button type="button" onClick={() => change(line.id, -1)}>Less</button>
            <output>{line.count}</output>
            <button type="button" onClick={() => change(line.id, 1)}>More</button>
            {line.count > 5 && <em>Many</em>}
          </li>
        ))}
      </ul>
      <ol>
        {lines.map((line) => <Row key={line.id} line={line} />)}
      </ol>
      {lines.length === 0 && <p>Nothing here</p>}
      <button type="button" onClick={add}>Add</button>
    </section>
  );
}
```

Everything in such a row is made in the browser, so:

- No list inside the row (`SS1312`). Flatten the data, or join it into a text.
- A text beside other text in a component of a row is one template string: ``{`Number ${n}`}``.
- No `ref`, and no `value={state}` alone. Bind the field of the row's item: `value={line.name}`, with a handler.
- Handlers of the same event may not nest, in the row or around it.

A component in a row:

- keeps its state for as long as its key is in the list;
- may use `$state`, `$derived`, `$effect`, `$resource`, stores and `$use` of a live context, not `$client` (`SS1311`);
- takes plain props: no children, no spread, no `load`, and **no handlers**. To act on the list from inside, change a store the list reads, or put the button in the row itself;
- holds no condition with JSX and no other component. Use `hidden={…}` on its elements.
