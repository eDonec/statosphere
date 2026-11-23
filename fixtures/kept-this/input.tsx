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

export default function Page() {
  return (
    <main>
      <Switch />
      <Rows items={["a", "b"]} />
    </main>
  );
}
