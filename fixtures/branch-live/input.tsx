import type { Children } from "statosphere";

interface User {
  name: string;
}

function Card({ name, visits }: { name: string; visits: number }) {
  let open = $state(false);
  const label = $derived(name.toUpperCase());
  return (
    <article>
      <h2 title={name.trim()}>{label}</h2>
      <button onClick={() => (open = !open)}>{open ? "Less" : "More"}</button>
      {open && <p>{visits.toFixed(0)} visits</p>}
    </article>
  );
}

function Panel({ children }: { children: Children }) {
  let hits = $state(0);
  return (
    <div>
      <button onClick={() => (hits += 1)}>{hits}</button>
      {children}
    </div>
  );
}

export function Account() {
  let user = $state<User | null>(null);
  let visits = $state(1);
  return (
    <section>
      <button onClick={() => (user = { name: "Ada " })}>Sign in</button>
      <button onClick={() => (visits += 1)}>Visit</button>
      {user ? <Card name={user.name} visits={visits} /> : <i>Nobody</i>}
      {visits > 1 && <div><Panel><b>{visits}</b></Panel></div>}
    </section>
  );
}

export default function Page() {
  return (
    <main>
      <Account />
    </main>
  );
}
