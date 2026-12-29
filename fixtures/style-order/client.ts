import { reconcile as $reconcile, text as $text } from "stato:helper/reconcile";
import { style as $style } from "stato:helper/style";
export function $Frame($root) {
  const [pad] = JSON.parse($root.dataset.p ?? $root.querySelector("[data-d]").textContent);
  let n = 1;
  const $d_size = () => (`${n}px`);
  const $e0 = $root.querySelector("[data-r=omii0]");
  const $e1 = $root.querySelector("[data-r=omii1]");
  const $t2 = $root.querySelector("[data-t=omii2]");
  const $e2 = $t2.content.firstElementChild;
  let $on2 = false;
  const $flush = () => {
    $style($e0, { "margin": $d_size(), "margin-top": pad });
    $e0.textContent = n;
    $e1.style.setProperty("margin-top", $d_size());
    $e1.textContent = n;
    if (!!(n > 2) !== $on2) ($on2 = !$on2) ? $t2.replaceWith($e2) : $e2.replaceWith($t2);
    if ($on2) {
      $style($e2, { "padding": 4, "padding-top": n > 3 ? $d_size() : undefined });
    }
  };
  $root.addEventListener("click", () => {
    (n += 1);
    $flush();
  });
}

export function $Frames($root) {
  let sizes = ["1px", "2px"];
  const $t0 = $root.querySelector("[data-t=wumt0]");
  const $k0 = (size) => size;
  const $fill0 = ($row) => {
    let $v0 = $row, $v1 = $row;
    return (size) => {
      $v0 = $style($row, { "margin-left": size, "margin-inline-start": "3px" }, $v0);
      if ($v1 !== ($v1 = size)) $text($row, $v1);
    };
  };
  const $list0 = $reconcile($t0, () => sizes, $k0, $fill0);
  const $flush = () => {
    $list0(0);
  };
  $root.addEventListener("click", () => {
    (sizes = sizes.toReversed());
    $flush();
  });
}
