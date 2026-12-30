import type { Children } from "statosphere";
function Box({ children }: { children?: Children }) {
  let on = $state(false);
  return <div><button type="button" class="show" onClick={() => (on = !on)}>show</button>{on ? <p>{children}</p> : null}</div>;
}
export default function Page() {
  let open = $state(false);
  let rows = $state([1]);
  return (
    <main>
      <button type="button" class="turn" onClick={() => (open = !open)}>turn</button>
      <button type="button" class="add" onClick={() => (rows = [...rows, rows.length + 1])}>add</button>
      <ul>{rows.map((row) => <li key={row}>{open ? <Box>{["a", "b"].map((one) => <i key={one}>{one}</i>)}</Box> : null}</li>)}</ul>
    </main>
  );
}
