export function People() {
  let people = $state([{ id: 1, tags: ["red", "blue"] }]);
  return (
    <div>
      <button onClick={() => (people = [])}>Clear</button>
      <ul>{people.map((p) => <li key={p.id}>{p.tags.join(", ")}</li>)}</ul>
    </div>
  );
}
