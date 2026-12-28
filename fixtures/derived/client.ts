export function $Derived($root) {
  const [max, suffix] = JSON.parse($root.dataset.p);
  let a = 1;
  let b = 2;
  let c = "x";
  let $dirty = 0;
  const $d_sum = () => (a + b);
  let $c_first;
  const $d_first = () => ($c_first ||= [{ first: c.slice(0, 1), size: c.length }])[0];
  const shout = () => c.toUpperCase() + suffix;
  const $one = ($n) => $root.querySelector("[data-r=jzou" + $n + "]");
  const $e0 = $one(0);
  const $e1 = $one(1);
  const $e2 = $one(2);
  const $e3 = $one(3);
  const $e4 = $one(4);
  const $flush = () => {
    const $mask = $dirty;
    $dirty = 0;
    if ($mask & 4) $c_first = 0;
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
      $e3.setAttribute("title", $d_first().first);
      $e3.textContent = $d_first().size;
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
