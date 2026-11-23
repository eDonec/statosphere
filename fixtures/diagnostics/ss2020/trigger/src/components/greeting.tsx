export function Greeting({ label }: { label: string }) {
  let shown = $state("");
  return <button onClick={() => (shown = label)}>{shown}</button>;
}
