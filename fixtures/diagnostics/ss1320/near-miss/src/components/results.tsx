export function Results() {
  let picked = $state("");
  return <button onClick={() => (picked = "one")}>{picked}</button>;
}
