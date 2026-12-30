import { reconcile as $reconcile, text as $text } from "stato:helper/reconcile";
import { store as $store } from "stato:helper/store";
export const cart = $store({ items: [] as Item[], open: false });
function add(item: Item) {
  cart.items = [...cart.items, item];
}

export function $AddButton($root) {
  const [item] = JSON.parse($root.dataset.p ?? $root.querySelector("[data-d]").textContent);
  $root.addEventListener("click", () => {
    add(item);
  });
}

export function $CartCount($root) {
  const [, $y0] = cart.$;
  const $flush = () => {
    $root.hidden = cart.items.length === 0;
    ($root.childNodes[1] ? $root : $root.lastChild || $root).textContent = cart.items.length;
  };
  $y0.add($flush);
  $flush();
}

export function $Drawer($root) {
  let filter = "";
  const [$x0, $y0] = cart.$;
  let $z1 = $root;
  let $z2 = $root;
  let $dirty = 0;
  let $busy, $out = 0;
  const $e1 = $root.querySelector("[data-r=daay1]");
  const $t2 = $root.querySelector("[data-t=daay2]");
  const $k2 = (item) => item.id;
  const $fill2 = ($row, $key) => {
    $row.setAttribute("data-k", $key);
    const $e3 = $row.querySelector("[data-r=daay3]");
    let $v0 = $row;
    return (item) => {
      if ($v0 !== ($v0 = item.name)) $text($e3, $v0);
    };
  };
  const $list2 = $reconcile($t2, () => cart.items, $k2, $fill2);
  const $at2 = ($el) => {
    const $key = $el.closest("[data-k]").dataset.k;
    let $it;
    cart.items.some(($x, $n) => `${$k2($x, $n)}` === $key && ($it = [$x, $n]));
    return $it;
  };
  const $pull = () => {
    Object.is($z1, $z1 = cart.open) || ($dirty |= 2);
    Object.is($z2, $z2 = cart.items) || ($dirty |= 4);
    return $dirty;
  };
  const $flush = () => {
    if ($busy) return;
    $busy = 1;
    $pull();
    try {
      do {
        const $mask = $dirty;
        $dirty = 0;
        if ($mask & 2) {
          $root.hidden = !cart.open;
        }
        if ($mask & 1) {
          $e1.value = filter;
        }
        if ($mask & 4) $list2(0);
      } while ($pull());
    } finally {
      $busy = 0;
      if ($out & 1) {
        $out &= -2;
        $y0.forEach(($f) => $f !== $flush && $f());
      }
    }
  };
  $y0.add($flush);
  $flush();
  const $sync = () => {
    if (filter !== (filter = $e1.value)) $dirty |= 1;
    if ($dirty) $flush();
  };
  $sync();
  addEventListener("pageshow", $sync);
  $root.addEventListener("click", ($ev) => {
    let $hit;
    if ($ev.target.closest("[data-r=daay0]")) {
      (($out |= 1, $x0.open = !cart.open));
      $flush();
    } else if (($hit = $ev.target.closest("[data-r=daay4]"))) {
      const $it = $at2($hit);
      if ($it) {
        let [item] = $it;
        (($x0.items = cart.items.filter(({ id }) => id !== item.id), $out |= 1));
        $flush();
      }
    }
  });
  $e1.addEventListener("input", (event) => {
    (($dirty |= 1, filter = event.currentTarget.value));
    $flush();
  });
}
