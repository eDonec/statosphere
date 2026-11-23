export function Events({ label }: { label: string }) {
  let n = $state(0);
  let last = $state("none");

  function bump() {
    n += 1;
  }
  const describe = (value: number) => `${label}: ${value}`;
  const initial = describe(0);

  return (
    <div class="events">
      <output>{describe(n)}</output>
      <small>{initial}</small>
      <p>{last}</p>
      <button onDblClick={() => (n = 0)}>reset</button>
      <input onFocus={() => (last = "focus")} />
      <button onClick={(e) => { e.stopPropagation(); n += 1; }}>+</button>
      <button title="minus" onClick={(e) => { n -= 1; last = e.currentTarget.title; }}>-</button>
      <button onClick={() => (last = "plain")}>plain</button>
      <section onMouseDown={() => (last = "section")}>
        <button onMouseDown={() => (last = "inner")}>inner</button>
      </section>
      <label onPointerDownCapture={() => (last = "capture")}>capture</label>
      <button onClick={bump}>bump</button>
      <input onKeyDown={(e) => { if (e.key !== "Enter") return; n += 10; }} />
    </div>
  );
}

export function Toggle() {
  let on = $state(false);

  return <button aria-pressed={on} onClick={() => (on = !on)}>toggle</button>;
}

export default function Page() {
  return (
    <main>
      <Events label="n" />
      <Toggle />
    </main>
  );
}
