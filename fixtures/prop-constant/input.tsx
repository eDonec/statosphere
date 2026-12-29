let made = 0;
const next = (): string => `field-${made++}`;

const Size = $context<{ size: number }>({ size: 1 });

function Field({ id, label }: { id?: string; label: string }) {
  const own = id ?? next();
  const long = label.length > 3;
  return (
    <p data-long={long}>
      <label for={own}>{label}</label>
      <input id={own} />
    </p>
  );
}

function Read({ label }: { label: string }) {
  const { size } = $use(Size);
  const shown = label.repeat(size);
  let log = $state("");
  return (
    <button type="button" title={shown} onClick={() => (log = shown)}>
      {log}
    </button>
  );
}

function Form() {
  let id = $state<string>();
  let size = $state(1);
  return (
    <form>
      <button
        type="button"
        onClick={() => {
          id = "given";
          size += 1;
        }}
      >
        Name
      </button>
      <Field id={id} label="Name" />
      <Size.Provider value={{ size }}>
        <Read label="ab" />
      </Size.Provider>
    </form>
  );
}

export default function Page() {
  return (
    <main>
      <Form />
      <Field label="Fixed" />
    </main>
  );
}
