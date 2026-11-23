function Card({ onPick, label }: { onPick: string; label: string }) {
  return <p title={label}>{onPick}</p>;
}

export function Picker() {
  let picked = $state(0);
  function pick() {
    picked += 1;
  }
  return (
    <div>
      <button onClick={pick}>{picked}</button>
      <Card onPick="pick" label="card" />
    </div>
  );
}
