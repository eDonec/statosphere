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
          <li key={line.id}>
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
      <button type="button" onClick={add}>Add</button>
    </section>
  );
}
```

Everything in such a row is made in the browser, so:

- The item holds data, not JSX (`SS1310`). Write the elements in the row.
- No `value={state}` alone. Bind the field of the item: `value={line.name}`, with a handler.
- No `ref` and no spread on an element of the row. Put them in a component.

A component in a row:

- keeps its state for as long as its key is in the list;
- may do what it does elsewhere: take children, handlers and a spread of the props, hold conditions and components, call `$ref` and `$id`. It takes no `load` and may not hold itself;
- ends its effects and requests when its item leaves the list, but not what `$client` started;
- costs least when it is given text and numbers only, and holds no condition, component or spread.

## Rows of components, and lists in rows

```tsx
import type { Children } from "statosphere";

interface Message {
  id: string;
  parts: { id: string; code: boolean; text: string }[];
}

function Bubble({ align, children, ...props }: { align: string; children?: Children } & JSX.IntrinsicElements["div"]) {
  return <div data-align={align} {...props}>{children}</div>;
}

function Remove({ onRemove }: { onRemove: () => void }) {
  return <button onClick={onRemove}>Remove</button>;
}

export function Chat() {
  let messages = $state<Message[]>([]);
  const add = () => (messages = [...messages, { id: String(messages.length), parts: [{ id: "0", code: false, text: "Hello" }] }]);

  return (
    <section onDblClick={add}>
      {messages.map((message) => (
        <Bubble key={message.id} align={message.id > "0" ? "end" : "start"}>
          {message.parts.map((part) => (part.code ? <pre key={part.id}>{part.text}</pre> : <p key={part.id}>{part.text}</p>))}
          <Remove onRemove={() => (messages = messages.filter(({ id }) => id !== message.id))} />
        </Bubble>
      ))}
    </section>
  );
}
```

- A list in a row has a `key` too. Its array is any expression.
- A row may be a condition with an element on every side. A new side makes a new row.
