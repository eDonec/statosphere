export function Box() {
  const box = $ref<HTMLDivElement>();
  $client(() => {
    const io = new IntersectionObserver(() => {});
    io.observe(box);
    return () => io.disconnect();
  });
  $client(async () => {
    if (await document.fonts.ready) return 1;
  });
  $client(() => () => box.focus());
  return <div ref={box} tabindex="-1">Box</div>;
}
