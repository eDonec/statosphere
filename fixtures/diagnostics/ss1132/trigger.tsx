export function Config() {
  const key = process.env.API_KEY ?? "";
  let shown = $state("");
  return <button onClick={() => (shown = key)}>{shown}</button>;
}
