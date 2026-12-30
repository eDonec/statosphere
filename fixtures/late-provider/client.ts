import { reconcile as $reconcile } from "stato:helper/reconcile";
import { push as $push, receive as $receive } from "stato:helper/props";
import { drop as $drop } from "stato:helper/rows";
import { consume as $consume, provide as $provide } from "stato:helper/context";
export function $Part($root) {
  const [$p0] = JSON.parse($root.dataset.p ?? [...$root.querySelectorAll("[data-d]")].at(-1).textContent);
  let start = $p0?.[0];
  let open = false;
  let value = $root;
  let $wait = !$p0;
  let $dirty = 0;
  const $flush = () => {
    const $mask = $dirty;
    $dirty = 0;
    if ($mask & 4) {
      $root.setAttribute("title", open ? "open" : "shut");
    }
  };
  const $y0 = new Set();
  $provide($root, {
    ntfiuq: {
      get start() { return start; },
      $: [, $y0],
    },
  });
  $receive($root, ([$n0]) => {
    Object.is(value, value = $n0) || ($dirty |= 1);
    if ($wait) {
      $wait = false;
      start = value;
      $dirty |= 2;
    }
    $flush();
  });
  $root.addEventListener("click", () => {
    (($dirty |= 4, open = !open));
    $flush();
  });
  $root.$end = () => {
  };
}

export function $Name($root) {
  const Shared = $consume($root, "ntfiuq");
  const [, $y0] = Shared.$;
  const $flush = () => {
    ($root.childNodes[1] || $root.querySelector("br") ? $root : $root.lastChild || $root).textContent = Shared.start;
  };
  $y0.add($flush);
  $flush();
  $root.$end = () => {
    $y0.delete($flush);
  };
}

export function $Rows($root) {
  let rows = [{ id: 1, name: "one" }];
  const $own = ($el) => $el.closest("[data-c=rkjr]") === $root;
  const $e0 = [...$root.querySelectorAll("[data-r=rkjr0]")].find($own);
  const $t1 = [...$root.querySelectorAll("[data-t=rkjr1]")].find($own);
  const $k1 = (row) => row.id;
  const $w1 = new Set();
  const $fill1 = ($row) => {
    $w1.add($row);
    const $e2 = $row.querySelector("[data-o=rkjr2]");
    return (row) => {
      $push($e2, [row.name]);
    };
  };
  const $list1 = $reconcile($t1, () => rows, $k1, $fill1);
  const $flush = () => {
    {
      $list1(0);
      $w1.forEach(($r) => $r.parentNode || ($w1.delete($r), $drop($r)));
    }
  };
  $e0.addEventListener("click", () => {
    (rows = [...rows, { id: rows.length + 1, name: "more" }]);
    $flush();
  });
}
