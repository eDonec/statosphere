export default function Index() {
  let count = $state(0);
  return <button onClick={() => count++}>{count}</button>;
}
