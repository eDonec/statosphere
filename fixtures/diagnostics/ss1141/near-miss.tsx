export function Badge({ count }: { count: number }) {
  let hidden = $state(false);
  return (
    <button hidden={hidden} onClick={() => (hidden = count > 0)}>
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
