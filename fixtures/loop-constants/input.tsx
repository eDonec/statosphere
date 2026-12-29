interface Day {
  text: string;
  on: boolean;
}

const month = (first: number, chosen: number): Day[] => Array.from({ length: 4 }, (_, i) => ({ text: `${first + i}`, on: chosen === i }));

function Cell({ day, onPick }: { day: Day; onPick: () => void }) {
  return <td class={day.on ? "on" : ""} onClick={onPick}>{day.text}</td>;
}

export function Calendar() {
  let first = $state(1);
  let chosen = $state(3);
  const days = $derived(month(first, chosen));

  return (
    <table onKeyDown={() => (first += 1)}>
      <tbody>
        <tr>
          {[0].map((at) => <Cell day={days[at]!} onPick={() => (chosen = at)} />)}
          {[1].map((at) => {
            const day = days[at]!;
            return <Cell day={day} onPick={() => { chosen = at; document.title = day.text; }} />;
          })}
        </tr>
        <tr>
          {["a", "b"].map((name, i) => {
            const label = name.toUpperCase();
            const day = days[i + 2]!;
            const { text, on } = day;
            return (
              <td data-on={on || undefined}>
                <button type="button" title={`${label} ${text}`} onClick={() => { chosen = i + 2; document.title = day.text; }}>{text}</button>
                {on && <b>{text}</b>}
              </td>
            );
          })}
        </tr>
      </tbody>
    </table>
  );
}

export function People({ people }: { people: { id: number; name: string; team: { name: string } }[] }) {
  let team = $state("");
  let chosen = $state(1);

  return (
    <ul>
      {people.filter((person) => person.team.name.includes(team)).map((person) => {
        const same = person.team.name === team;
        const mark = same ? "*" : `${person.id === chosen}`;
        return (
          <li key={person.id} class={mark}>
            <button type="button" onClick={() => { team = same ? "" : person.team.name; chosen = person.id; }}>{person.name}</button>
            <i hidden={!same}>{mark}</i>
          </li>
        );
      })}
    </ul>
  );
}

export default function Page() {
  return (
    <main>
      <Calendar />
      <People people={[{ id: 1, name: "Ada", team: { name: "Core" } }, { id: 2, name: "Bo", team: { name: "Web" } }]} />
    </main>
  );
}
