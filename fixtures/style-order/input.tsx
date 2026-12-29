export function Frame({ pad }: { pad: string }) {
  let n = $state(1);
  const size = $derived(`${n}px`);
  return (
    <button onClick={() => (n += 1)}>
      <b style={{ color: "red", margin: size, "margin-top": pad }}>{n}</b>
      <i style={{ margin: "2px", "margin-top": `${n}px` }}>{n}</i>
      <s style={{ margin: "2px", "margin-top": size }}>{n}</s>
      {n > 2 && <u style={{ color: "red", padding: "4px", "padding-top": n > 3 ? size : undefined }}>more</u>}
    </button>
  );
}

export function Frames() {
  let sizes = $state(["1px", "2px"]);
  return (
    <ul onClick={() => (sizes = sizes.toReversed())}>
      {sizes.map((size) => <li key={size} style={{ color: "red", "margin-left": size, "margin-inline-start": "3px" }}>{size}</li>)}
    </ul>
  );
}

export default function Page() {
  return (
    <main>
      <Frame pad="2px" />
      <Frames />
    </main>
  );
}
