export function Box() {
  const box = $ref<HTMLDivElement>();
  $client(() => {
    box.focus();
  });
  return <div ref={box} tabindex="-1">Box</div>;
}
