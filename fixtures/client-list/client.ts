import { reconcile as $reconcile } from "stato:helper/reconcile";
import { safeUrl as $safeUrl } from "stato:helper/safe-url";
const formatPrice = (price: number): string => `${price.toFixed(2)} EUR`;

export function $ProductList($root) {
  const [$p0, currency] = JSON.parse($root.dataset.p ?? $root.querySelector("[data-d]").textContent);
  let shown = $p0;
  let picked = "";
  let place = 0;
  let $dirty = 0;
  const $t0 = $root.querySelector("[data-t=lcwx0]");
  const $e8 = $root.querySelector("[data-r=lcwx8]");
  const $k0 = (p, i) => p.id;
  const $fill0 = ($row, p, i) => {
    const $q = ($n) => $row.querySelector("[data-r=lcwx" + $n + "]");
    $row.className = [(picked === p.id) && "on"].filter(Boolean).join(" ");
    $row.setAttribute("title", currency);
    const $e2 = $q(2);
    const $u2 = p.image;
    const $v2 = $u2 == null || $u2 === false ? null : $safeUrl($u2 === true ? "" : String($u2), 1);
    if ($v2 !== $e2.getAttribute("src")) $v2 === null ? $e2.removeAttribute("src") : $e2.setAttribute("src", $v2);
    $q(3).textContent = p.name;
    const $e4 = $q(4);
    $e4.setAttribute("value", p.price);
    $e4.textContent = formatPrice(p.price);
    $q(5).textContent = currency;
    $q(6).textContent = i + 1;
  };
  const $at0 = ($el) => {
    const $key = $el.closest("[data-k]").dataset.k;
    const $items = shown;
    const $i = $items.findIndex(($x, $n) => String($k0($x, $n)) === $key);
    return $i < 0 ? undefined : [$items[$i], $i];
  };
  const $flush = () => {
    const $mask = $dirty;
    $dirty = 0;
    if ($mask & 3) $reconcile($t0, shown, $k0, $fill0);
    if ($mask & 4) {
      $e8.textContent = place;
    }
  };
  $root.addEventListener("click", ($ev) => {
    const $hit = $ev.target.closest("[data-r=lcwx1]");
    if ($hit) {
      const $it = $at0($hit);
      if ($it) {
        let [p] = $it;
        (($dirty |= 2, picked = p.id));
        $flush();
      }
    }
  });
  $root.addEventListener("dblclick", ($ev) => {
    const $hit = $ev.target.closest("[data-r=lcwx7]");
    if ($hit) {
      const $it = $at0($hit);
      if ($it) {
        let [p, i] = $it;
        try {
          ($dirty |= 4, place = i); (shown = shown.filter((other) => other.id !== p.id), $dirty |= 1);
        } finally {
          $flush();
        }
      }
    }
  });
}

export function $InStock($root) {
  const [$p0] = JSON.parse($root.dataset.p ?? $root.querySelector("[data-d]").textContent);
  let all = $p0;
  let open = true;
  let $dirty = 0;
  const $e2 = $root.querySelector("[data-r=zrou2]");
  const $t2 = document.createElement("template");
  let $on2 = true;
  const $t3 = $e2.querySelector("[data-t=zrou3]");
  const $k3 = ({ id, name }) => id;
  const $fill3 = ($row, { id, name }) => {
    $row.textContent = name;
  };
  const $flush = () => {
    const $mask = $dirty;
    $dirty = 0;
    let $m2 = $mask;
    if ($mask & 2) {
      if (!!(open) !== $on2) {
        $m2 = -1;
        ($on2 = !$on2) ? $t2.replaceWith($e2) : $e2.replaceWith($t2);
      }
    }
    if ($on2) {
      if ($m2 & 1) $reconcile($t3, (all.filter((p) => !p.sold)), $k3, $fill3);
    }
  };
  $root.addEventListener("click", ($ev) => {
    const $hit = $ev.target;
    if ($hit.closest("[data-r=zrou0]")) {
      ((all = all.toReversed(), $dirty |= 1));
      $flush();
    } else if ($hit.closest("[data-r=zrou1]")) {
      (($dirty |= 2, open = !open));
      $flush();
    }
  });
}

export function $Later($root) {
  let found = null;
  const $e0 = $root.querySelector("[data-r=gjed0]");
  const $t1 = $root.querySelector("[data-t=gjed1]");
  const $k1 = (p) => p.id;
  const $fill1 = ($row, p) => {
    const $u0 = p.image;
    const $v0 = $u0 == null || $u0 === false ? null : $safeUrl($u0 === true ? "" : String($u0), 0);
    if ($v0 !== $row.getAttribute("href")) $v0 === null ? $row.removeAttribute("href") : $row.setAttribute("href", $v0);
    $row.textContent = p.name;
  };
  const $flush = () => {
    $reconcile($t1, (found) ?? [], $k1, $fill1);
  };
  $e0.addEventListener("click", () => {
    (found = [{ id: "a", name: "A", image: "/a.jpg", price: 1, sold: false }]);
    $flush();
  });
}
