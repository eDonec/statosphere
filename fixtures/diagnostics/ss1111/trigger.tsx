export function Box() {
  let n = $state(0);
  const box = $ref<HTMLDivElement>();
  return (
    <div ref={box}>
      <button onClick={() => (n += 1)}>Add</button>
      <output>{n + box.clientWidth}</output>
    </div>
  );
}
