export function People() {
  let people = $state([{ id: 1, name: "Ada" }]);
  $client(() => {
    people = [{ id: 1, name: "Ada" }, { id: 2, name: "Grace" }];
  });
  return <ul>{people.map((p) => <li key={p.id}>{p.name}</li>)}</ul>;
}

export default function Page() {
  return <People />;
}
