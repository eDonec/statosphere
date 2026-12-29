import { reconcile as $reconcile, text as $text } from "stato:helper/reconcile";
import { $Swatch } from "stato:part/input.tsx#Swatch";
export function $Meter($root) {
  let n = 1;
  const $d_width = () => (`${n * 10}%`);
  const $e0 = $root.querySelector("[data-r=dxjp0]");
  const $t1 = $root.querySelector("[data-t=dxjp1]");
  const $e1 = $t1.content.firstElementChild;
  let $on1 = false;
  const $flush = () => {
    $e0.style.setProperty("width", $d_width());
    ((n > 1 ? 1 : undefined)) == null || ((n > 1 ? 1 : undefined)) === false ? $e0.style.removeProperty("opacity") : $e0.style.setProperty("opacity", (n > 1 ? 1 : undefined));
    ($e0.lastChild || $e0).textContent = n;
    if (!!(n > 2) !== $on1) ($on1 = !$on1) ? $t1.replaceWith($e1) : $e1.replaceWith($t1);
    if ($on1) {
      $e1.style.setProperty("width", $d_width());
    }
  };
  $root.addEventListener("click", () => {
    (n += 1);
    $flush();
  });
}

export function $Swatches($root) {
  let colors = ["red", "blue"];
  const $t0 = $root.querySelector("[data-t=xgvm0]");
  const $k0 = (color) => color;
  const $fill0 = ($row) => {
    const $e1 = $row.querySelector("[data-r=xgvm1]");
    const $e2 = $row.querySelector("[data-r=xgvm2]");
    let $v0 = $row, $v1 = $row, $f2;
    return (color) => {
      if ($v0 !== ($v0 = color)) $e1.style.setProperty("color", $v0);
      if ($v1 !== ($v1 = color)) $text($e1, $v1);
      const $a2 = { width: 2, color: color };
      $f2 ? $f2($a2) : ($f2 = $Swatch($e2, $a2));
    };
  };
  const $list0 = $reconcile($t0, () => colors, $k0, $fill0);
  const $flush = () => {
    $list0(0);
  };
  $root.addEventListener("click", () => {
    (colors = colors.toReversed());
    $flush();
  });
}
