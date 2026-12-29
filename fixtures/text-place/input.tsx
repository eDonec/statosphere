function Icon() {
  return <svg aria-hidden="true" />;
}

function Maybe({ on }: { on: boolean }) {
  return on ? <b>on</b> : null;
}

export function Day({ noted = false, units = 0 }: { noted?: boolean; units?: number }) {
  let day = $state(1);
  let name = $state("");

  return (
    <div class="day">
      <button onClick={() => { day += 1; name += "x"; }}>Next</button>
      <em>{day}<small>first</small></em>
      <i>{day}{noted && <small>note</small>}</i>
      <i>{noted ? <small>note</small> : null}{name}</i>
      <u>
        <small>one</small>
        {name}
        <small>two</small>
        {day}
      </u>
      <p><Icon />{name}<small>before</small></p>
      <p>{day > 2 && <b>open</b>}{name}</p>
      <p>{name}{null}</p>
      <s>{day}{units && <small>zero</small>}</s>
      <s>{day}<Maybe on={noted} /></s>
      <s>Day {day}</s>
      <s>{day}{name}</s>
    </div>
  );
}

export function Root({ names }: { names: string[] }) {
  let at = $state(0);

  return (
    <button onClick={() => (at += 1)}>{names[at] ?? ""}<small>of {names.length}</small></button>
  );
}

export function Picks({ items }: { items: string[] }) {
  let chosen = $state(0);

  return (
    <ul>
      {items.map((item, i) => (
        <li><button onClick={() => (chosen = i)}>pick</button>{chosen === i ? item : ""}</li>
      ))}
    </ul>
  );
}

export function Rows() {
  let rows = $state<{ id: number; name?: string }[]>([{ id: 1, name: "a" }, { id: 2 }]);

  return (
    <ul>
      {rows.map((row) => (
        <li key={row.id}>{row.name ?? ""}<button onClick={() => (rows = rows.map((other) => (other === row ? { ...row, name: `${row.name ?? ""}b` } : other)))}>add</button>{row.id}</li>
      ))}
    </ul>
  );
}

export default function Page() {
  return (
    <main>
      <Day />
      <Day noted />
      <Root names={["a", "b"]} />
      <Picks items={["x", "y"]} />
      <Rows />
    </main>
  );
}
