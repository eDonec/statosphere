import { text as $text } from "stato:helper/reconcile";
export const $Item = ($row, $props) => {
  let $v0 = $row;
  const $next = ({ text }) => {
    if ($v0 !== ($v0 = text)) $text($row, $v0);
  };
  $next($props);
  return $next;
};
