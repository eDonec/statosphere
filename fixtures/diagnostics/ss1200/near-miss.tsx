export function Clicker() {
  let count = $state(0);
  function click() {
    count += 1;
  }
  return <button onClick={click}>{count}</button>;
}
