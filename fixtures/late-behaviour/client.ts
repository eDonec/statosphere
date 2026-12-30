import { reconcile as $reconcile } from "stato:helper/reconcile";
import { push as $push, receive as $receive } from "stato:helper/props";
import popover from "./popover.client.ts";

export function $Popup($root) {
  const [$p0, side] = JSON.parse($root.dataset.p ?? $root.querySelector("[data-d]").textContent);
  let first = $p0?.[0];
  let open = $root;
  let $wait = !$p0;
  let $dirty = 0;
  const $e0 = $root.querySelector("[data-r=yvon0]");
  const $flush = () => {
    const $mask = $dirty;
    $dirty = 0;
    if ($mask & 2) {
      $e0.dataset.p = JSON.stringify({ open: first, side });
    }
  };
  $receive($root, ([$n0]) => {
    Object.is(open, open = $n0) || ($dirty |= 1);
    if ($wait) {
      $wait = false;
      first = open;
      $dirty |= 2;
    }
    $flush();
  });
}

export function $Rows($root) {
  let rows = [{ id: 1, open: true }];
  const $e0 = $root.querySelector("[data-r=rkjr0]");
  const $t1 = $root.querySelector("[data-t=rkjr1]");
  const $k1 = (row) => row.id;
  const $fill1 = ($row) => {
    const $e2 = $row.querySelector("[data-o=rkjr2]");
    return (row) => {
      $push($e2, [row.open]);
    };
  };
  const $list1 = $reconcile($t1, () => rows, $k1, $fill1);
  const $flush = () => {
    $list1(0);
  };
  $e0.addEventListener("click", () => {
    (rows = [...rows, { id: rows.length + 1, open: false }]);
    $flush();
  });
}
