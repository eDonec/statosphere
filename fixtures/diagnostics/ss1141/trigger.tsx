export function Badge({ count }: { count: number }) {
  return (
    <button onClick={() => (count = 0)}>
      <span>{count}</span>
    </button>
  );
}

export function Box() {
  let count = $state(0);
  return (
    <div>
      <button onClick={() => count++}>Add</button>
      <Badge count={count} />
    </div>
  );
}
