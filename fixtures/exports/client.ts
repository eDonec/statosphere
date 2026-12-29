const base = 2;
export const STEP = base + 3;
export const LIMITS = { low: 1, high: [10, 20] };
function label(n: number): string {
  return `#${n}`;
}
export function padded(n: number): string {
  return label(n).padStart(4);
}
export { label as tag };

export function $Step($root) {
  let n = 0;
  const $flush = () => {
    ($root.childNodes[1] ? $root : $root.lastChild || $root).textContent = n;
  };
  $root.addEventListener("click", () => {
    (n += STEP);
    $flush();
  });
}
