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
  const $text = ($el, $value) => {
    ($el.childNodes[1] || $el.querySelector("br") ? $el : $el.lastChild || $el).textContent = $value;
  };
  const $one = ($n) => $root.querySelector("[data-r=jzou" + $n + "]");
  const $e0 = $one(0);
  const $e1 = $one(1);
  const $e2 = $one(2);
  const $e3 = $one(3);
  const $e4 = $one(4);
  const $flush = () => {
    const $mask = $dirty;
    $dirty = 0;
    if ($mask & 3) {
      $text($e0, $d_sum());
    }
    if ($mask & 7) {
      $text($e1, `${$d_sum()} ${c}`);
    }
    if ($mask & 1) {
      $text($e2, (max - a));
    }
    if ($mask & 4) {
      $e3.setAttribute("title", $d_first());
      $text($e3, $d_size());
      $text($e4, shout());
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
