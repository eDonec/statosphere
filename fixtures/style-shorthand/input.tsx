export function Meter({ height }: { height: string }) {
  let n = $state(1);
  const width = $derived(`${n * 10}%`);
  const opacity = $derived(n > 1 ? 1 : undefined);

  return (
    <button onClick={() => (n += 1)}>
      <b style={{ width, opacity, height }}>{n}</b>
      {n > 2 && <i style={{ width }}>wide</i>}
    </button>
  );
}

function Swatch({ color, width }: { color: string; width: number }) {
  return <b style={{ color, width: `${width}px` }}>{color}</b>;
}

export function Swatches() {
  let colors = $state(["red", "blue"]);

  return (
    <ul onClick={() => (colors = colors.toReversed())}>
      {colors.map((color) => (
        <li key={color}>
          <i style={{ color }}>{color}</i>
          <Swatch color={color} width={2} />
        </li>
      ))}
    </ul>
  );
}

export default function Page() {
  return (
    <main>
      <Meter height="2px" />
      <Swatches />
    </main>
  );
}
