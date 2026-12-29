import { reconcile as $reconcile, text as $text } from "stato:helper/reconcile";
export function $Bar($root) {
  const [$p0, $p1] = JSON.parse($root.dataset.p);
  let width = $p0;
  const $e0 = $root.querySelector("[data-r=qfqa0]");
  const $flush = () => {
    if (!$p1) $root.style.setProperty("width", `${width}%`);
    $root.style.setProperty("--value", width);
    $e0.textContent = width;
  };
  $e0.addEventListener("click", () => {
    (width += 1);
    $flush();
  });
}

export function $Page($root) {
  const [$p0] = JSON.parse($root.dataset.p);
  let rows = [{ id: 1, wide: true }];
  const $e0 = $root.querySelector("[data-r=ynor0]");
  const $t1 = $root.querySelector("[data-t=ynor1]");
  const $k1 = (row) => row.id;
  const $fill1 = ($row) => {
    let $v0 = $row, $v1 = $row, $v2 = $row;
    return (row) => {
      if ($v0 !== ($v0 = row.wide ? "100%" : undefined)) if (!$p0) ($v0 ?? false) === false ? $row.style.removeProperty("width") : $row.style.setProperty("width", $v0);
      if ($v1 !== ($v1 = row.id)) $row.style.setProperty("--row", $v1);
      if ($v2 !== ($v2 = row.id)) $text($row, $v2);
    };
  };
  const $list1 = $reconcile($t1, () => rows, $k1, $fill1);
  const $flush = () => {
    $list1(0);
  };
  $e0.addEventListener("click", () => {
    (rows = [...rows, { id: rows.length + 1, wide: false }]);
    $flush();
  });
}
