export function People() {
  let people = $state([{ id: 1, tags: ["red", "blue"] }]);
  return (
    <div>
      <button onClick={() => (people = [])}>Clear</button>
      <ul>{people.map((p) => <li key={p.id}>{p.tags.map((tag) => <b key={tag}>{tag}</b>)}</li>)}</ul>
    </div>
  );
}
