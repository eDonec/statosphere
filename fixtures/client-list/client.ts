import { reconcile as $reconcile, text as $text } from "stato:helper/reconcile";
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
  const $k0 = (p) => p.id;
  const $fill0 = ($row, $key) => {
    $row.setAttribute("data-k", $key);
    const $q = ($n) => $row.querySelector("[data-r=lcwx" + $n + "]");
    const $e2 = $q(2);
    const $e3 = $q(3);
    const $e4 = $q(4);
    const $e5 = $q(5);
    const $e6 = $q(6);
    let $v0 = $row.className, $v1 = $row, $v2 = $row, $v3 = $row, $v4 = $row, $v5 = $row, $v6 = $row, $v7 = $row;
    return (p, i, $now) => {
      if ($now & 2) {
        if ($v0 !== ($v0 = [(picked === p.id) && "on"].filter(Boolean).join(" "))) $row.className = $v0;
      }
      if ($now < 0) {
        if ($v1 !== ($v1 = currency)) $row.setAttribute("title", $v1);
        if ($v2 !== ($v2 = p.image)) {
          let $u = $v2;
          if (($u ?? false) === false) $e2.removeAttribute("src");
          else if (($u = $safeUrl($u === true ? "" : `${$u}`, 1)) !== $e2.getAttribute("src")) $e2.setAttribute("src", $u);
        }
        if ($v3 !== ($v3 = p.name)) $text($e3, $v3);
        if ($v4 !== ($v4 = p.price)) $e4.setAttribute("value", $v4);
        if ($v5 !== ($v5 = formatPrice(p.price))) $text($e4, $v5);
        if ($v6 !== ($v6 = currency)) $text($e5, $v6);
        if ($v7 !== ($v7 = i + 1)) $text($e6, $v7);
      }
    };
  };
  const $list0 = $reconcile($t0, () => shown, $k0, $fill0);
  const $at0 = ($el) => {
    const $key = $el.closest("[data-k]").dataset.k;
    let $it;
    shown.some(($x, $n) => `${$k0($x, $n)}` === $key && ($it = [$x, $n]));
    return $it;
  };
  const $flush = () => {
    const $mask = $dirty;
    $dirty = 0;
    if ($mask & 3) $list0($mask & 1 ? -1 : $mask, $mask & 1);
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
  const $fill3 = ($row) => {
    let $v0 = $row;
    return ({ id, name }) => {
      if ($v0 !== ($v0 = name)) $text($row, $v0);
    };
  };
  const $list3 = $reconcile($t3, () => (all.filter((p) => !p.sold)), $k3, $fill3);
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
      if ($m2 & 1) $list3(0);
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
  const $url = ($el, $name, $u, $media) => {
    if (($u ?? false) === false) $el.removeAttribute($name);
    else if (($u = $safeUrl($u === true ? "" : `${$u}`, $media)) !== $el.getAttribute($name)) $el.setAttribute($name, $u);
  };
  const $k1 = (p) => p.id;
  const $fill1 = ($row) => {
    const $e3 = $row.querySelector("[data-r=gjed3]");
    let $v0 = $row, $v1 = $row, $v2 = $row;
    return (p) => {
      if ($v0 !== ($v0 = p.image)) $url($row, "href", $v0, 0);
      if ($v1 !== ($v1 = p.image)) $url($e3, "src", $v1, 1);
      if ($v2 !== ($v2 = p.name)) (/#|FONT/.test($row.lastChild?.nodeName) || $row.append(""), $row.lastChild).textContent = $v2;
    };
  };
  const $list1 = $reconcile($t1, () => (found) ?? [], $k1, $fill1);
  const $flush = () => {
    $list1(0);
  };
  $e0.addEventListener("click", () => {
    (found = [{ id: "a", name: "A", image: "/a.jpg", price: 1, sold: false }]);
    $flush();
  });
}
