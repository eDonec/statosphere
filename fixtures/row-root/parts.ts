import { text as $text } from "stato:helper/reconcile";
export const $Item = ($root, $props) => {
  let { todo } = $props;
  let editing = false;
  const $e0 = $root.firstElementChild;
  let $v0 = $root.className, $v1 = $root;
  const $flush = () => {
    if ($v0 !== ($v0 = [(true) && "item", (editing) && "editing"].filter(Boolean).join(" "))) $root.className = $v0;
    if ($v1 !== ($v1 = todo.title)) $text($e0, $v1);
  };
  $flush();
  $e0.addEventListener("click", () => {
    (editing = !editing);
    $flush();
  });
  const $next = ($props) => {
    ({ todo } = $props);
    $flush();
  };
  return $next;
};

import { text as $text } from "stato:helper/reconcile";
export const $Name = ($row, $props) => {
  const $e0 = $row.firstElementChild;
  let $v0 = $row.className, $v1 = $row;
  const $next = ({ todo, strong }) => {
    if ($v0 !== ($v0 = [(strong) && "strong"].filter(Boolean).join(" "))) $row.className = $v0;
    if ($v1 !== ($v1 = todo.title)) $text($e0, $v1);
  };
  $next($props);
  return $next;
};
