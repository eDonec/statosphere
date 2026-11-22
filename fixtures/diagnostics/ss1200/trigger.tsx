export function Clicker() {
  const handlers = { click: () => console.log("click") };
  return <button onClick={handlers.click}>Go</button>;
}
