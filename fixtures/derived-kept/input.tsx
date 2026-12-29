interface Day {
  text: string;
  on: boolean;
}

const month = (first: number, chosen: number): Day[] => Array.from({ length: 4 }, (_, i) => ({ text: `${first + i}`, on: chosen === i }));

export function Calendar() {
  let first = $state(1);
  let chosen = $state(3);
  let open = $state(false);
  const days = $derived(month(first, chosen));
  const next = $derived(first + 1);

  return (
    <div>
      <button type="button" onClick={() => (first = next)}>{next}</button>
      <button type="button" onClick={() => (open = !open)}>{open ? "Hide" : "Show"}</button>
      {[0, 1, 2, 3].map((i) => (
        <i aria-label={days[i]!.text} data-on={days[i]!.on || undefined} onClick={() => { chosen = i; document.title = days[i]!.text; }}>{days[i]!.text}</i>
      ))}
    </div>
  );
}

export function Count({ limit }: { limit: number }) {
  let n = $state(0);
  const words = $derived(`${n} of ${limit}`.split(" "));
  const word = (at: number) => words[at] ?? "";

  return (
    <p onClick={() => { n += 1; document.title = word(0); }}>
      <b>{word(0)}</b>
      <i>{word(1)}</i>
      <u>{word(2)}</u>
    </p>
  );
}

export function Chosen() {
  let ids = $state([1]);
  let text = $state("");
  const known = $derived(new Set(ids));

  return (
    <p onClick={() => (ids = [...ids, ids.length + 1])} onKeyDown={(event) => (text = event.key)}>
      {[1, 2, 3].filter((id) => known.has(id)).join(text)}
    </p>
  );
}

export function Twice() {
  let n = $state(0);
  const text = $derived(String(n));

  return <p title={text} onClick={() => (n += 1)}>{text}</p>;
}

export default function Page() {
  return (
    <main>
      <Calendar />
      <Count limit={3} />
      <Chosen />
      <Twice />
    </main>
  );
}
