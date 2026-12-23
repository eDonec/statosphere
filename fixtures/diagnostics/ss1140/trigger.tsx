function Badge({ count }: { count: number }) {
  return <span>{count}</span>;
}

export function Stepper() {
  let count = $state(0);
  return (
    <div>
      <button onClick={() => count++}>Add</button>
      <Badge count={count} />
    </div>
  );
}
