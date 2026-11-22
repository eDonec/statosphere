export function List() {
  let items = $state<string[]>([]);
  return <button onClick={() => (items = [...items, "x"])}>Add</button>;
}
