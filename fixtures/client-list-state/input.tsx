import type { Live } from "statosphere";

interface Line {
  id: string;
  name: string;
  cents: number;
}

const money = (cents: number): string => (cents / 100).toFixed(2);

function Money({ cents, note = "" }: { cents: Live<number>; note?: string }) {
  return (
    <span class="money" title={note}>
      <data value={String(cents)}>{money(cents)}</data>
    </span>
  );
}

function Note({ name, start = 0 }: { name: string; start?: number }) {
  let open = $state(false);
  let count = $state(start);
  const label = $derived(`${name}: ${count}`);
  const add = () => {
    count += 1;
  };
  return (
    <div class="note">
      <button type="button" aria-expanded={open} onClick={() => (open = !open)}>
        {label}
      </button>
      <button type="button" onClick={add}>
        Add
      </button>
      <p hidden={!open}>{`${label} for ${name}`}</p>
    </div>
  );
}

const Like = () => {
  let liked = $state(false);
  return (
    <button type="button" onClick={() => (liked = !liked)}>
      {liked ? "Liked" : "Like"}
    </button>
  );
};

export function Lines({ first }: { first: Line[] }) {
  let lines = $state(first);
  const total = $derived(lines.reduce((sum, { cents }) => sum + cents, 0));
  return (
    <div>
      <button type="button" onClick={() => (lines = lines.toReversed())}>
        Turn
      </button>
      <ul>
        {lines.map((line) => (
          <li key={line.id}>
            <Money cents={line.cents} note="each" />
            <Note name={line.name} />
            <Like />
          </li>
        ))}
      </ul>
      <Money cents={total} />
    </div>
  );
}

export default function Page() {
  return (
    <main>
      <Like />
      <Lines first={[{ id: "a", name: "Mug", cents: 1250 }]} />
    </main>
  );
}
