import { cart } from "./shop.ts";

export const Size = $context.live<{ size: string }>();

export function Clock({ every = 1000, label }: { every?: number; label: string }) {
  let ticks = $state(0);
  $effect(() => {
    const timer = setInterval(() => (ticks = Date.now()), every);
    return () => clearInterval(timer);
  });
  return <b title={label}>{ticks}</b>;
}

export function Stock(props: { id: string }) {
  const stock = $resource(({ signal }) => fetch(`/stock/${props.id}`, { signal }).then((r) => r.json() as Promise<number>), { initial: 0 });
  return <i aria-busy={stock.loading}>{stock.value}</i>;
}

export function Line({ id }: { id: string }) {
  const line = $derived(cart.lines.find((entry) => entry.id === id)!);
  return (
    <p>
      <span>{line.name}</span>
      <button type="button" onClick={() => (cart.lines = cart.lines.filter((entry) => entry.id !== id))}>Remove</button>
    </p>
  );
}

export function Sized({ name }: { name: string }) {
  const config = $use(Size);
  return <button type="button" onClick={() => (config.size = name)}>{`${name} ${config.size}`}</button>;
}

export function Hello() {
  $effect(() => {
    document.title = "Hello";
    return () => (document.title = "");
  });
  return <em>Hello</em>;
}

export function Rows() {
  let ids = $state(["a"]);
  return (
    <div>
      <button type="button" onClick={() => (ids = [])}>Clear</button>
      <ul>
        {ids.map((id) => (
          <li key={id}>
            <Clock label={id} />
            <Stock id={id} />
            <Sized name={id} />
            <Hello />
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Lines() {
  return (
    <ol>
      {cart.lines.map((line) => (
        <li key={line.id}>
          <Line id={line.id} />
        </li>
      ))}
    </ol>
  );
}

export default function Shop() {
  let size = $state("m");
  return (
    <section>
      <Size.Provider value={{ size }}>
        <Rows />
      </Size.Provider>
      <Lines />
    </section>
  );
}
