export const lists = `import type { Children } from "statosphere";

function Tag({ text }: { text: string }) {
  return <b class="tag">{text}</b>;
}

function Card({ title, children }: { title: string; children: Children }) {
  return <section title={title}>{children}</section>;
}

export function Counter({ start, children }: { start: number; children?: Children }) {
  let n = $state(start);
  return <p class="counter"><button type="button" onClick={() => n++}>{n}</button>{children}</p>;
}

interface Item {
  id: string;
  parts: string[];
}

export function List({ items, note }: { items: Item[]; note?: string }) {
  return (
    <ul title={note}>
      {items.map((item, index) => (
        <li key={item.id}>
          <Tag text={item.id} />
          <Card title={item.id}>
            {item.parts.map((part) => <i key={part}>{part}</i>)}
          </Card>
          {item.parts.length > 1 ? <em>many</em> : <u>few</u>}
          <Counter start={index}><span>{item.id}</span></Counter>
        </li>
      ))}
    </ul>
  );
}

export function Sorted({ films, year, open }: { films: { name: string; year: number }[]; year: number; open: boolean }) {
  return (
    <div class="sorted">
      {open && <ol>{films.filter((film) => film.year >= year).toSorted((a, b) => a.year - b.year).map((film) => <li key={film.name}>{film.name}</li>)}</ol>}
    </div>
  );
}

export function Derived({ words }: { words: string[] }) {
  const shown = $derived(words.toReversed());
  return <ul class="derived">{shown.map((word) => <li key={word}>{word}</li>)}</ul>;
}

export const films = [{ name: "New", year: 2020 }, { name: "Old", year: 1950 }, { name: "Mid", year: 2000 }];

export function Demo() {
  let items = $state<Item[]>([{ id: "a", parts: ["x"] }]);
  let year = $state(1990);
  let open = $state(false);
  return (
    <div class="demo">
      <button type="button" class="add" onClick={() => { items = [...items, { id: "b", parts: ["y", "z"] }]; year = 1900; open = true; }}>Add</button>
      <List items={items} />
      <Sorted films={films} year={year} open={open} />
      <Derived words={items.map((item) => item.id)} />
    </div>
  );
}
`;
