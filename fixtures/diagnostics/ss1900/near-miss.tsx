export function Title() {
  let count = $state(0);
  $effect(() => {
    const run = async () => {
      document.title = await Promise.resolve(`${count} clicks`);
    };
    void run();
  });
  return <button onClick={() => (count += 1)}>{count}</button>;
}
