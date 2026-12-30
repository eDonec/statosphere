export function $Toggle($root) {
  const [$p0, $p1, $p2] = JSON.parse($root.dataset.p);
  let open = false;
  const $flush = () => {
    ($root.childNodes[1] || $root.querySelector("br") ? $root : $root.lastChild || $root).textContent = open ? $p0 : `${$p1} (${$p2})`;
  };
  $root.addEventListener("click", () => {
    (open = !open);
    $flush();
  });
}
