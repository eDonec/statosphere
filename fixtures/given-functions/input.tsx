import type { Children } from "statosphere";

interface Country {
  code: string;
  name: string;
}

type TextOf = (one: Country) => string;

const Root = $context<{ picked: string; textOf?: TextOf }>();

function List({ picked, textOf, children }: { picked: string; textOf?: TextOf; children: Children }) {
  return (
    <div role="listbox">
      <Root.Provider value={{ picked, textOf }}>{children}</Root.Provider>
    </div>
  );
}

function Row({ value }: { value: Country }) {
  const { picked, textOf } = $use(Root);
  return (
    <div role="option" aria-selected={value.code === picked}>
      {textOf ? textOf(value) : value.code}
    </div>
  );
}

function Badge({ value, textOf }: { value: Country; textOf?: TextOf }) {
  return <b>{textOf ? textOf(value) : value.code}</b>;
}

function Still({ value, textOf }: { value: Country; textOf: TextOf }) {
  return <i>{textOf(value)}</i>;
}

const upper = (one: Country): string => one.name.toUpperCase();

export default function Page({ mark = "- " }: { mark?: string }) {
  let rows = $state([{ code: "US", name: "United States" }]);
  let first = $state({ code: "CA", name: "Canada" });
  return (
    <section>
      <button
        type="button"
        onClick={() => {
          rows = [...rows, first];
          first = { code: "FR", name: "France" };
        }}
      >
        Add
      </button>
      <List picked="US" textOf={(one) => mark + one.name}>
        {rows.map((one) => (
          <Row key={one.code} value={one} />
        ))}
      </List>
      <Badge value={first} textOf={upper} />
      <Badge value={first} />
      <Still value={{ code: "DE", name: "Germany" }} textOf={upper} />
    </section>
  );
}
