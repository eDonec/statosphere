export function $Counter($root) {
  const [$p0, step] = JSON.parse($root.dataset.p);
  let count = $p0;
  const $e1 = $root.querySelector("[data-r=vdir1]");
  const $flush = () => {
    ($e1.childNodes[1] ? $e1 : $e1.lastChild || $e1).textContent = count;
  };
  $root.addEventListener("click", ($ev) => {
    const $hit = $ev.target;
    if ($hit.closest("[data-r=vdir0]")) {
      (count -= step);
      $flush();
    } else if ($hit.closest("[data-r=vdir2]")) {
      (count += step);
      $flush();
    }
  });
}
