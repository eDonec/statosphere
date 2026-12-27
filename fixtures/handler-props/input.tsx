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
    </main>
  );
}
