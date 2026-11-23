export function Switch() {
  let flips = $state(0);
  return (
    <div class="switch">
      <button onClick={function () { this.classList.toggle("on"); flips += 1; }}>Flip</button>
      <output>{flips}</output>
    </div>
  );
}

export function Rows({ items }: { items: string[] }) {
  let picks = $state(0);
  return (
    <div class="rows">
      <ul>
        {items.map((item) => (
          <li onClick={async function () { this.classList.toggle("on"); picks += 1; }}>{item}</li>
        ))}
      </ul>
      <output>{picks}</output>
    </div>
  );
}

export function Pair() {
  let n = $state(0);
  return (
    <div class="pair">
      <button onClick={function () { this.classList.toggle("on"); n += 1; }}><b>Plus</b></button>
      <button onClick={() => (n -= 1)}>Minus</button>
      <output>{n}</output>
    </div>
  );
}

export default function Page() {
  return (
    <main>
      <Switch />
      <Rows items={["a", "b"]} />
      <Pair />
    </main>
  );
}
