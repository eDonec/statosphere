export function Counter() {
  let count = $state(0);
  if (count > 3) console.log("big");
  return <button onClick={() => (count += 1)}>+</button>;
}
