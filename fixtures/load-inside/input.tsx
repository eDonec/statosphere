import mark from "./mark.client.ts";

function Toggle({ label }: { label: string }) {
  let on = $state(false);
  return <button aria-pressed={on} onClick={() => (on = !on)}>{label}</button>;
}

function Panel() {
  let open = $state(false);
  return (
    <section aria-expanded={open} onDblClick={() => (open = !open)}>
      <Toggle label="Waits" />
      <Toggle label="Touched" load="interact" />
      <Toggle label="At once" load="eager" />
      <i use={mark}>waits</i>
      <b use={mark} load="eager">at once</b>
    </section>
  );
}

export default function Page() {
  return <main><Panel load="visible" /></main>;
}
