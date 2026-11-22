export function Counter() {
  let count = $state(0);
  return <button onClick={() => (count = 1)}>{count}</button>;
}
