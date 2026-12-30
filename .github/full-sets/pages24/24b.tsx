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
      <section>{open ? <ul>{rows.map((row) => <li key={row}><Box>{["a", "b"].map((one) => <i key={one}>{one}</i>)}</Box></li>)}</ul> : null}</section>
    </main>
  );
}
