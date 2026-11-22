export function List() {
  let items = $state<string[]>([]);
  return <button onClick={() => items.push("x")}>Add</button>;
}
