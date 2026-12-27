export function Counter({ start }: { start: number }) {
  let count = $state(start);
  return (
    <button type="button" onClick={() => (count += 1)}>
      Clicked {count} times
    </button>
  );
}
