function Name({ name }: { name: string }) {
  return <li>{name}</li>;
}

export function People({ people }: { people: { id: number; name: string }[] }) {
  let query = $state("");
  return (
    <div>
      <input value={query} onInput={(e) => (query = e.currentTarget.value)} />
      <ul>{people.filter((p) => p.name.includes(query)).map((p) => <li key={p.id}><ul><Name name={p.name} /></ul></li>)}</ul>
    </div>
  );
}
