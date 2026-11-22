export function Counter() {
  let count = $state(0);
  count = 1;
  return <button onClick={() => (count += 1)}>{count}</button>;
}
