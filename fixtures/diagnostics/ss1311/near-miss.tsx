import type { Live } from "statosphere";

function Like({ name }: { name: string }) {
  let liked = $state(false);
  return <button onClick={() => (liked = !liked)}>{liked ? `Liked ${name}` : `Like ${name}`}</button>;
}

function Age({ years }: { years: Live<number> }) {
  return <i>{years}</i>;
}

function Clock() {
  let now = $state(0);
  $effect(() => {
    const timer = setInterval(() => (now = Date.now()), 1000);
    return () => clearInterval(timer);
  });
  return <b>{now}</b>;
}

export function People() {
  let people = $state([{ id: 1, name: "Ada", years: 36 }]);
  return (
    <div>
      <button onClick={() => (people = [])}>Clear</button>
      <ul>{people.map((p) => <li key={p.id}><b>{p.name}</b><Like name={p.name} /><Clock /><Age years={p.years} /></li>)}</ul>
    </div>
  );
}
