import { text as $text } from "stato:helper/reconcile";
export const $Swatch = ($row, $props) => {
  let $v0 = $row, $v1 = $row, $v2 = $row;
  const $next = ({ color, width }) => {
    if ($v0 !== ($v0 = color)) $row.style.setProperty("color", $v0);
    if ($v1 !== ($v1 = `${width}px`)) $row.style.setProperty("width", $v1);
    if ($v2 !== ($v2 = color)) $text($row, $v2);
  };
  $next($props);
  return $next;
};
