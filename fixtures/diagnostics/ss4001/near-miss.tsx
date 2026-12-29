export function Meter({ unit }: { unit: string }) {
  let n = $state(0);
  return (
    <div>
      <button onClick={() => n++}>Add</button>
      <output>{`${n} ${unit}`}</output>
      <output>{n}</output>
      <p>{n}<b>x</b>{n > 1 ? unit : ""}<i>y</i>{unit + n}</p>
      <p style={`--progress:${n};color:red`} class={["bar", n > 1 && "full"]} title={n > 1 ? "Full" : undefined}>Bar</p>
      <p style={{ width: `${n}px`, "--n": n }} aria-hidden={n > 1}>Width</p>
      <button disabled={n > 1} aria-pressed={n > 1}>Off</button>
    </div>
  );
}

export default function Page() {
  return <Meter unit="km" />;
}
