export function Title() {
  let count = $state(0);
  $effect(async () => {
    document.title = await Promise.resolve(`${count} clicks`);
  });
  return <button onClick={() => (count += 1)}>{count}</button>;
}
