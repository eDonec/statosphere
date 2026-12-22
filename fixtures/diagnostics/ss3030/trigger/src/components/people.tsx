const people = Array.from({ length: 2001 }, (_, index) => ({ id: index }));

export function People() {
  let first = $state(false);
  return (
    <ul onClick={() => (first = !first)}>
      {people.slice(0, first ? 1 : people.length).map((p) => <li key={p.id}>{p.id}</li>)}
    </ul>
  );
}
