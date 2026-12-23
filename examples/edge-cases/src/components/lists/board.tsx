import { Note } from "./note";

export function Board({ start }: { start: string[] }) {
  let names = $state(start);
  return (
    <section class="board">
      <input class="order" aria-label="Order" onInput={(e) => (names = e.currentTarget.value.split(""))} />
      <ol>
        {names.map((name) => (
          <li key={name}><Note name={name} /></li>
        ))}
      </ol>
    </section>
  );
}
