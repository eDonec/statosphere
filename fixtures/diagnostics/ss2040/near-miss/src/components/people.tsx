const people = [{ id: 1 }, { id: 2 }];

export function People() {
  let last = $state(false);
  return (
    <ul onClick={() => (last = !last)}>
      {people.filter((p) => !last || p.id === 1).map((p) => <li key={p.id}>{p.id}</li>)}
    </ul>
  );
}
