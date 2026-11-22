export function Counter() {
  let count = $state(0);
  const double = $derived(count * 2);
  function log() {
    console.log(count);
  }
  return <button onClick={() => log()}>+</button>;
}
