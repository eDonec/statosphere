export function Toggle({ label }: { label: string }) {
  let on = $state(false);
  return <button aria-pressed={on} onClick={() => (on = !on)}>{label}</button>;
}

export default function Page() {
  const wide = "(min-width: 40rem)";
  return (
    <main>
      <Toggle label="Eager" />
      <Toggle load="visible" label="Visible" />
      <Toggle label="Idle" load="idle" />
      <Toggle load={"interact"} label="Interact" />
      <Toggle load={{ media: wide }} label="Media" />
    </main>
  );
}
