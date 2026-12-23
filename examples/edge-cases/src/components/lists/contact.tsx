export interface Person {
  id: number;
  name: string;
}

export function Contact({ person, marked }: { person: Person; marked: string }) {
  let calls = $state(0);
  const called = $derived(calls > 0);
  return (
    <tr class={{ called, marked: marked === person.name }}>
      <td>{person.name}</td>
      <td><button type="button" onClick={() => (calls += 1)}>{`Call ${person.name} ${calls}`}</button></td>
    </tr>
  );
}
