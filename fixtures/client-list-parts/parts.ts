import { text as $text } from "stato:helper/reconcile";
const money = (cents: number): string => (cents / 100).toFixed(2);
export const $Price = ($row, $props) => {
  const $e0 = $row.firstElementChild;
  const $e1 = $row.firstElementChild.nextElementSibling;
  let $v0 = $row, $v1 = $row, $v2 = $row, $v3 = $row;
  const $next = ({ cents, currency = "EUR", strong }) => {
    if ($v0 !== ($v0 = strong)) ($v0) == null || ($v0) === false ? $row.removeAttribute("data-strong") : $row.setAttribute("data-strong", ($v0) === true ? "" : $v0);
    if ($v1 !== ($v1 = currency)) $text($e0, $v1);
    if ($v2 !== ($v2 = `${cents}px`)) $e1.style.setProperty("width", $v2);
    if ($v3 !== ($v3 = money(cents))) $text($e1, $v3);
  };
  $next($props);
  return $next;
};

import { safeUrl as $safeUrl } from "stato:helper/safe-url";
export const $Mark = ($row, $props) => {
  let $v0 = $row;
  const $next = (props) => {
    if ($v0 !== ($v0 = props.href)) {
      let $u = $v0;
      if (($u ?? false) === false) $row.removeAttribute("href");
      else if (($u = $safeUrl($u === true ? "" : `${$u}`, 0)) !== $row.getAttribute("href")) $row.setAttribute("href", $u);
    }
  };
  $next($props);
  return $next;
};
