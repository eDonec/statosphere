export function Counter({ start }: { start: number }) {
  return <button onClick={() => (start += 1)}>+</button>;
}
