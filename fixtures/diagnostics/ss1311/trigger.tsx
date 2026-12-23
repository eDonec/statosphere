function Clock() {
  let seconds = $state(0);
  $effect(() => {
    const timer = setInterval(() => seconds++, 1000);
    return () => clearInterval(timer);
  });
  return <b>{seconds}</b>;
}

export function People() {
  let people = $state([{ id: 1, name: "Ada" }]);
  return (
    <div>
      <button onClick={() => (people = [])}>Clear</button>
      <ul>{people.map((p) => <li key={p.id}><b>{p.name}</b><Clock /></li>)}</ul>
    </div>
  );
}
