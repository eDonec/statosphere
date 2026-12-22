export function Ending() {
  let status = $state("idle");

  return (
    <div class="ending">
      <button onClick={async () => { try { return await fetch("/late"); } finally { status = "returned"; } }}>Return</button>
      <button onClick={() => { try { throw new Error("stop"); } finally { status = "thrown"; } }}>Throw</button>
      <output>{status}</output>
    </div>
  );
}

export default function Page() {
  return <Ending />;
}
