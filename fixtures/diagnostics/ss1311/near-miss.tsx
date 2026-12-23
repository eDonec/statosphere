function Like() {
  let liked = $state(false);
  return <button onClick={() => (liked = !liked)}>{liked ? "Liked" : "Like"}</button>;
}

export function People() {
  let people = $state([{ id: 1, name: "Ada" }]);
  return (
    <div>
      <button onClick={() => (people = [])}>Clear</button>
      <ul>{people.map((p) => <li key={p.id}><b>{p.name}</b></li>)}</ul>
      <Like />
    </div>
  );
}
