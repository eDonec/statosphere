import { reconcile as $reconcile } from "stato:helper/reconcile";
import { $Entry as $$Entry, $on_Entry } from "stato:part/input.tsx#Entry";
import { push as $push, receive as $receive } from "stato:helper/props";
export function $Entry($root) {
  const [step, first] = JSON.parse($root.dataset.p ?? $root.querySelector("[data-d]").textContent);
  let count = 0;
  let label = $root;
  let $dirty = 0;
  const $e0 = $root.querySelector("[data-r=zhyo0]");
  const $flush = () => {
    const $mask = $dirty;
    $dirty = 0;
    if ($mask & 1) {
      $root.setAttribute("data-now", label);
    }
    if ($mask & 2) {
      ($e0.childNodes[1] || $e0.querySelector("br") ? $e0 : $e0.lastChild || $e0).textContent = `${first} ${count}`;
    }
  };
  $receive($root, ([$n0]) => {
    Object.is(label, label = $n0) || ($dirty |= 1);
    $flush();
  });
  $e0.addEventListener("click", () => {
    (($dirty |= 2, count += step));
    $flush();
  });
}

export function $Entries($root) {
  let label = "a";
  let items = [{ id: 1, label: "a" }];
  let $dirty = 0;
  const $e0 = $root.querySelector("[data-r=dxoe0]");
  const $e1 = $root.querySelector("[data-o=dxoe1]");
  const $t2 = $root.querySelector("[data-t=dxoe2]");
  const $k2 = (item) => item.id;
  const $fill2 = ($row) => {
    let $f3;
    return (item) => {
      const $a3 = { label: item.label, step: item.id };
      $f3 ? $f3($a3) : ($f3 = $$Entry($row, $a3));
    };
  };
  const $list2 = $reconcile($t2, () => items, $k2, $fill2);
  $on_Entry($t2.parentNode);
  const $flush = () => {
    const $mask = $dirty;
    $dirty = 0;
    if ($mask & 1) {
      $push($e1, [label]);
    }
    if ($mask & 2) $list2(0);
  };
  $dirty |= 2;
  $flush();
  $e0.addEventListener("click", () => {
    try {
      ($dirty |= 1, label += "x");
          ($dirty |= 2, items = [...items, { id: items.length + 1, label }]);
    } finally {
      $flush();
    }
  });
}
