export function Box() {
  const box = $ref<HTMLDivElement>();
  $client(() => {
    box.focus();
  });
  return <div tabindex="-1">Box</div>;
}
