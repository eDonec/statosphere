export function Panel() {
  let open = $state(false);
  return (
    <div style="display: flex">
      <button onClick={() => (open = !open)}>Toggle</button>
      <p hidden={!open}>Text</p>
    </div>
  );
}

export default function Page() {
  return <Panel />;
}
