export function $Derived($root) {
  const [max, suffix] = JSON.parse($root.dataset.p);
  let a = 1;
  let b = 2;
  let c = "x";
  let $dirty = 0;
  const $d_sum = () => (a + b);
  const $d_first = () => ({ first: c.slice(0, 1), size: c.length }).first;
  const $d_size = () => ({ first: c.slice(0, 1), size: c.length }).size;
  const shout = () => c.toUpperCase() + suffix;
  const $e0 = $root.querySelector("[data-r=jzou0]");
  const $e1 = $root.querySelector("[data-r=jzou1]");
  const $e2 = $root.querySelector("[data-r=jzou2]");
  const $e3 = $root.querySelector("[data-r=jzou3]");
  const $e4 = $root.querySelector("[data-r=jzou4]");
  const $flush = () => {
    const $mask = $dirty;
    $dirty = 0;
    if ($mask & 3) {
      $e0.textContent = $d_sum();
    }
    if ($mask & 7) {
      $e1.textContent = `${$d_sum()} ${c}`;
    }
    if ($mask & 1) {
      $e2.textContent = (max - a);
    }
    if ($mask & 4) {
      $e3.setAttribute("title", $d_first());
      $e3.textContent = $d_size();
      $e4.textContent = shout();
    }
  };
  $root.addEventListener("click", ($ev) => {
    const $hit = $ev.target;
    if ($hit.closest("[data-r=jzou5]")) {
      (($dirty |= 1, a += 1));
      $flush();
    } else if ($hit.closest("[data-r=jzou6]")) {
      try {
        ($dirty |= 2, b += 1); ($dirty |= 4, c = `${c}${$d_sum()}`);
      } finally {
        $flush();
      }
    }
  });
}
