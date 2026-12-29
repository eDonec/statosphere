function Entry({ label, step }: { label: string; step: number }) {
  let first = $state(label);
  let count = $state(0);
  return (
    <li data-now={label}>
      <button type="button" onClick={() => (count += step)}>
        {`${first} ${count}`}
      </button>
      <i>{first}</i>
    </li>
  );
}

function Entries() {
  let label = $state("a");
  let items = $state([{ id: 1, label: "a" }]);
  return (
    <section>
      <button
        type="button"
        onClick={() => {
          label += "x";
          items = [...items, { id: items.length + 1, label }];
        }}
      >
        Add
      </button>
      <ol>
        <Entry label={label} step={1} />
      </ol>
      <ul>
        {items.map((item) => (
          <Entry key={item.id} label={item.label} step={item.id} />
        ))}
      </ul>
    </section>
  );
}

export default function Page() {
  return (
    <main>
      <Entries />
      <ol>
        <Entry label="alone" step={2} />
      </ol>
    </main>
  );
}
