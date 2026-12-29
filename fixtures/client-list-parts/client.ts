import { reconcile as $reconcile } from "stato:helper/reconcile";
import { $Price } from "stato:part/input.tsx#Price";
import { $Mark } from "stato:part/input.tsx#Mark";
export function $Lines($root) {
  const [$p0] = JSON.parse($root.dataset.p ?? [...$root.querySelectorAll("[data-d]")].at(-1).textContent);
  let lines = $p0;
  let currency = "EUR";
  let $dirty = 0;
  const $e0 = $root.querySelector("[data-r=trre0]");
  const $t1 = $root.querySelector("[data-t=trre1]");
  const $k1 = (line) => line.id;
  const $fill1 = ($row) => {
    const $e3 = $row.querySelector("[data-r=trre3]");
    const $e4 = $row.querySelector("[data-r=trre4]");
    let $v0 = $row, $v2 = $row, $f3, $f4;
    return (line, $n, $now) => {
      if ($now < 0) {
        if ($v0 !== ($v0 = line.name)) (/#|FONT/.test($row.firstChild?.nodeName) || $row.prepend(""), $row.firstChild).textContent = $v0;
      }
      if ($now & 2) {
        if ($now < 0 | $v2 !== ($v2 = currency)) {
          const $a3 = { strong: true, cents: line.cents, currency: $v2 };
          $f3 ? $f3($a3) : ($f3 = $Price($e3, $a3));
        }
      }
      if ($now < 0) {
        const $a4 = { href: line.href };
        $f4 ? $f4($a4) : ($f4 = $Mark($e4, $a4));
      }
    };
  };
  const $list1 = $reconcile($t1, () => lines, $k1, $fill1);
  const $flush = () => {
    const $mask = $dirty;
    $dirty = 0;
    if ($mask & 3) $list1($mask & 2, $mask & 1);
  };
  $e0.addEventListener("click", () => {
    try {
      (((lines = lines.toReversed(), $dirty |= 1)), (($dirty |= 2, currency = "USD")));
    } finally {
      $flush();
    }
  });
}
