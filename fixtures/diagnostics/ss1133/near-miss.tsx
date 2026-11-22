export function Counter({ start }: { start: number }) {
  let count = $state(start);
  return <button onClick={() => (count += 1)}>{count}</button>;
}
