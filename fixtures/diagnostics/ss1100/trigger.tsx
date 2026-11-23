let shared = $state(1);

function useCount() {
  let c = $state(2);
  return c + shared;
}

export function Counter() {
  const n = $state(0);
  if (Math.random() > 2) {
    let m = $state(1);
    m += useCount();
  }
  return <output>{n}</output>;
}
