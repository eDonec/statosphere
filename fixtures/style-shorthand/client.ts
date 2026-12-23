import { reconcile as $reconcile } from "stato:helper/reconcile";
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
    $e0.textContent = n;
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
  const $fill0 = ($row, color) => {
    const $e1 = $row.querySelector("[data-r=xgvm1]");
    $e1.style.setProperty("color", color);
    $e1.textContent = color;
    $Swatch($row.querySelector("[data-r=xgvm2]"), { width: 2, color: color });
  };
  const $flush = () => {
    $reconcile($t0, colors, $k0, $fill0);
  };
  $root.addEventListener("click", () => {
    (colors = colors.toReversed());
    $flush();
  });
}
