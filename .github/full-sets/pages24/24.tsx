import type { Children } from "statosphere";
const list = ["a", "b"];
function Box({ children }: { children?: Children }) {
  let on = $state(false);
  return <div><button type="button" class="show" onClick={() => (on = !on)}>Show</button>{on ? <p>{children}</p> : null}</div>;
}
function P() {
  let rows = $state<{ id: number; own: string[] }[]>([]);
  
  return (
    <div>
      <button type="button" id="add" onClick={() => (rows = [...rows, { id: rows.length, own: ["x", "y"] }])}>Add</button>
      <ul>{rows.map((row) => <li key={row.id}><Box>{list.map((one) => <i key={one}>{one}</i>)}</Box></li>)}</ul>
    </div>
  );
}
export default () => <P />;
