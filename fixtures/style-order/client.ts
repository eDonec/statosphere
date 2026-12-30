import { reconcile as $reconcile, text as $text } from "stato:helper/reconcile";
import { style as $style } from "stato:helper/style";
export function $Frame($root) {
  const [pad] = JSON.parse($root.dataset.p ?? $root.querySelector("[data-d]").textContent);
  let n = 1;
  const $d_size = () => (`${n}px`);
  const $text = ($el, $value) => {
    ($el.childNodes[1] || $el.querySelector("br") ? $el : $el.lastChild || $el).textContent = $value;
  };
  const $one = ($n) => $root.querySelector("[data-r=omii" + $n + "]");
  const $e0 = $one(0);
  const $e1 = $one(1);
  const $e2 = $one(2);
  const $t3 = $root.querySelector("[data-t=omii3]");
  const $e3 = $t3.content.firstElementChild;
  let $on3 = false;
  const $flush = () => {
    $style($e0, { "margin": $d_size(), "margin-top": pad });
    $text($e0, n);
    $e1.style.setProperty("margin-top", `${n}px`);
    $text($e1, n);
    $style($e2, { "margin": "2px", "margin-top": $d_size() });
    $text($e2, n);
    if (!!(n > 2) !== $on3) ($on3 = !$on3) ? $t3.replaceWith($e3) : $e3.replaceWith($t3);
    if ($on3) {
      $style($e3, { "padding": "4px", "padding-top": n > 3 ? $d_size() : undefined });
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
