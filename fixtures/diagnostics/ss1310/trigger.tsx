interface Person {
  id: number;
  name: string;
  icon: JSX.Element;
}

export function People({ first }: { first: Person }) {
  let people = $state<Person[]>([]);
  return (
    <div>
      <button onClick={() => (people = [])}>Clear</button>
      <p>{first.name}</p>
      <ul>{people.map((p) => <li key={p.id}>{p.icon}</li>)}</ul>
    </div>
  );
}
