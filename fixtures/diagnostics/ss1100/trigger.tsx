export function Counter() {
  const n = $state(0);
  if (Math.random() > 2) {
    let m = $state(1);
    m += 1;
  }
  return <output>{n}</output>;
}
