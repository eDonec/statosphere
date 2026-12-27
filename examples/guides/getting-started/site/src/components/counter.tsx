export function Counter({ start }: { start: number }) {
  let count = $state(start);

  return (
    <p>
      <button type="button" onClick={() => (count += 1)}>Add one</button> <output>{count}</output>
    </p>
  );
}
