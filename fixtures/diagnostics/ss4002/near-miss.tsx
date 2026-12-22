export function Loop() {
  let n = $state(0);
  $effect(() => {
    if (n < 50) n = n + 1;
  });
  return <output>{n}</output>;
}

export default function Page() {
  return <Loop />;
}
