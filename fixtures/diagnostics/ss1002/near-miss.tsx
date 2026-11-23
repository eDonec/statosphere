async function load(): Promise<string> {
  return "ready";
}

export async function Status() {
  const message = await load();
  let text = $state("");
  return <button onClick={() => (text = String(message))}>{text}</button>;
}
