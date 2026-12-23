import { reconcile as $reconcile } from "stato:helper/reconcile";
import { $Price } from "stato:part/input.tsx#Price";
import { $Mark } from "stato:part/input.tsx#Mark";
export function $Lines($root) {
  const [$p0] = JSON.parse($root.dataset.p ?? [...$root.querySelectorAll("[data-d]")].at(-1).textContent);
  let lines = $p0;
  let currency = "EUR";
  const $own = ($el) => $el.closest("[data-c=trre]") === $root;
  const $e0 = [...$root.querySelectorAll("[data-r=trre0]")].find($own);
  const $t1 = [...$root.querySelectorAll("[data-t=trre1]")].find($own);
  const $k1 = (line) => line.id;
  const $fill1 = ($row, line) => {
    const $q = ($n) => $row.querySelector("[data-r=trre" + $n + "]");
    $q(2).textContent = line.name;
    $Price($q(3), { strong: true, cents: line.cents, currency: currency });
    $Mark($q(4), { href: line.href });
  };
  const $flush = () => {
    $reconcile($t1, lines, $k1, $fill1);
  };
  $e0.addEventListener("click", () => {
    try {
      ((lines = lines.toReversed()), (currency = "USD"));
    } finally {
      $flush();
    }
  });
}
