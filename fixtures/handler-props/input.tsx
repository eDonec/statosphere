import type { Children } from "statosphere";

interface ButtonProps {
  class?: string;
  type?: "button" | "submit";
  disabled?: boolean;
  onClick?: (event: MouseEvent) => void;
  children?: Children;
}

export function Button({ class: name = "", children, ...rest }: ButtonProps) {
  return (
    <button class={["button", name]} type="button" {...rest}>
      {children}
    </button>
  );
}

export function Counter() {
  let count = $state(0);
  return (
    <div>
      <Button onClick={() => count++} disabled={count > 2}>
        Add
      </Button>
      <b>{count}</b>
    </div>
  );
}

export function Choice({ value, onPick }: { value: string; onPick?: (value: string) => void }) {
  return (
    <button type="button" onClick={() => onPick?.(value)}>
      {value}
    </button>
  );
}

export function Detail({ id, onOpen }: { id: string; onOpen?: (id: string, open: boolean) => void }) {
  let seen = $state(0);
  return (
    <details onClick={() => (seen += 1)}>
      <summary>{onOpen !== undefined ? <b>{seen}</b> : <i>{id}</i>}</summary>
      <button type="button" onClick={(event) => onOpen?.(id, event.isTrusted)}>
        Open
      </button>
    </details>
  );
}

export function Row({ id, onOpen }: { id: string; onOpen?: (id: string) => void }) {
  return <button type="button" onClick={() => onOpen?.(id)}>{id}</button>;
}

export function Gate({ shut, onClick }: { shut: boolean; onClick?: () => void }) {
  return <p title={shut ? "shut" : "open"}><Button onClick={shut ? undefined : onClick}>Go</Button></p>;
}

export function Picker({ values }: { values: string[] }) {
  let picked = $state("none");
  function pick(value: string) {
    picked = value;
  }
  return (
    <div>
      {values.map((value) => (
        <Choice value={value} onPick={pick} />
      ))}
      {values.map((value) => (
        <Button onClick={() => pick(value)}>{value}</Button>
      ))}
      <Row id={picked} onOpen={pick} />
      <Gate shut={picked === "none"} onClick={() => (picked = "none")} />
      <b>{picked}</b>
    </div>
  );
}

export default function Page() {
  return (
    <main>
      <Counter />
      <Picker values={["a", "b"]} />
      <Button class="plain">Static</Button>
      <Choice value="alone" />
      <Detail id="x" onOpen={(id) => console.log(id)} />
      <Detail id="y" />
    </main>
  );
}
