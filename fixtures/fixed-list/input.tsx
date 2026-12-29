function Item({ text }: { text: string }) {
  return <b>{text}</b>;
}

export function List({ items, label }: { items: string[]; label: string }) {
  return (
    <ul aria-label={label}>
      {items.map((item) => (
        <li key={item}>
          <Item text={item} />
          {item === "b" ? <i>second</i> : <u>other</u>}
        </li>
      ))}
    </ul>
  );
}

export function Marked({ films, year }: { films: { id: number; year: number }[]; year: number }) {
  return (
    <ol>
      {films.filter((film) => film.year > year).map((film) => (
        <li key={film.id} title={String(film.year + year)}>
          {film.id}
        </li>
      ))}
    </ol>
  );
}

const films = [
  { id: 1, year: 1990 },
  { id: 2, year: 2010 },
];

export function Demo() {
  let items = $state(["a"]);
  let year = $state(2000);
  return (
    <div>
      <button type="button" onClick={() => { items = [...items, "b"]; year++; }}>
        Add
      </button>
      <List items={items} label="Moving" />
      <Marked films={films} year={year} />
    </div>
  );
}

export default function Page() {
  return (
    <main>
      <List items={["a", "b"]} label="Fixed" />
      <Marked films={films} year={2000} />
      <Demo />
    </main>
  );
}
