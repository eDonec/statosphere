export function Box() {
  const box = $ref<HTMLDivElement>();
  $client(() => {
    if (box.hidden) return;
    const io = new IntersectionObserver((entries) => {
      return entries.length;
    });
    io.observe(box);
  });
  $client(async () => {
    await document.fonts.ready;
    return;
  });
  $client(() => [box].push(box));
  return <div ref={box} tabindex="-1">Box</div>;
}
