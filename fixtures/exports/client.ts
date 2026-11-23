const base = 2;
export const STEP = base + 3;
function label(n: number): string {
  return `#${n}`;
}
export { label as tag };

export function $Step($root) {
  let n = 0;
  const $flush = () => {
    $root.textContent = n;
  };
  $root.addEventListener("click", () => {
    (n += STEP);
    $flush();
  });
}
