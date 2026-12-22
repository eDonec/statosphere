export function Box() {
  let n = $state(0);
  const box = $ref<HTMLDivElement>();
  return (
    <div ref={box}>
      <button onClick={() => (n += box.clientWidth)}>Add</button>
      <output>{n}</output>
    </div>
  );
}
