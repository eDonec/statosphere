export function Panel() {
  let open = $state(false);
  return (
    <div>
      <button onClick={() => (open = !open)}>Toggle</button>
      <p hidden={!open} style="display: flex">Text</p>
    </div>
  );
}

export default function Page() {
  return <Panel />;
}
