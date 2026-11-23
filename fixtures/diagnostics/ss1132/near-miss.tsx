export function Config() {
  const url = process.env.PUBLIC_API_URL ?? "";
  let shown = $state("");
  return <button onClick={() => (shown = url)}>{shown}</button>;
}
