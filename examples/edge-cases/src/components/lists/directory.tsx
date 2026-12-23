import { Contact, type Person } from "./contact";

export function Directory({ people }: { people: Person[] }) {
  let query = $state("");
  let down = $state(false);
  return (
    <section class="directory">
      <input aria-label="Find" value={query} onInput={(e) => (query = e.currentTarget.value)} />
      <button type="button" onClick={() => (down = !down)}>Turn</button>
      <table>
        <tbody>
          {people
            .filter((person) => person.name.includes(query))
            .toSorted((a, b) => (down ? b.id - a.id : a.id - b.id))
            .map((person) => <Contact key={person.id} person={person} marked={query} />)}
        </tbody>
      </table>
    </section>
  );
}
