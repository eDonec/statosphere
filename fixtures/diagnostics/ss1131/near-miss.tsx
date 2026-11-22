export function Stamp({ names }: { names: string[] }) {
  let shown = $state("");
  return <button onClick={() => (shown = names.join(", "))}>{shown}</button>;
}
