export function Counter() {
  let count = $state(0);
  const double = count * 2;
  return <button onClick={() => (count += 1)}>+{double}</button>;
}
