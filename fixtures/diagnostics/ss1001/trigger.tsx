export function Counter() {
  let count = $state(0);
  return (
    <>
      <output>{count}</output>
      <button onClick={() => (count += 1)}>+</button>
    </>
  );
}
