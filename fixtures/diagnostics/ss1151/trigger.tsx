export function Title() {
  let count = $state(0);
  const label = $derived(`${count} clicks`);
  function show() {
    document.title = label;
  }
  $effect(() => {
    document.title = label;
  }, [label]);
  $effect(show);
  $client();
  return <button onClick={() => (count += 1)}>{count}</button>;
}
