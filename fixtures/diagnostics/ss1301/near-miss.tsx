function Name({ name }: { name: string }) {
  return <li>{name}</li>;
}

export function People({ people }: { people: { id: number; name: string }[] }) {
  let query = $state("");
  return (
    <div>
      <input value={query} onInput={(e) => (query = e.currentTarget.value)} />
      <ul>{people.filter((p) => p.name.includes(query)).map((p) => <li key={p.id}><Name name={p.name} /></li>)}</ul>
    </div>
  );
}
