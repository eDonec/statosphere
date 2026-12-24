import { text as $text } from "stato:helper/reconcile";
const money = (cents: number): string => (cents / 100).toFixed(2);
export const $Money = ($row, $props) => {
  const $e0 = $row.firstElementChild;
  let $v0 = $row, $v1 = $row, $v2 = $row;
  const $next = ({ cents, note = "" }) => {
    if ($v0 !== ($v0 = note)) $row.setAttribute("title", $v0);
    if ($v1 !== ($v1 = String(cents))) $e0.setAttribute("value", $v1);
    if ($v2 !== ($v2 = money(cents))) $text($e0, $v2);
  };
  $next($props);
  return $next;
};

import { text as $text } from "stato:helper/reconcile";
export const $Note = ($root, $props) => {
  let { name, start = 0 } = $props;
  const $d_label = () => (`${name}: ${count}`);
  const add = () => {
    count += 1;
  };
  let open = false;
  let count = start;
  const $e0 = $root.firstElementChild;
  const $e1 = $root.firstElementChild.nextElementSibling;
  const $e2 = $root.firstElementChild.nextElementSibling.nextElementSibling;
  let $v0 = $root, $v1 = $root, $v2 = $root, $v3 = $root;
  const $flush = () => {
    if ($v0 !== ($v0 = open)) $e0.ariaExpanded = $v0;
    if ($v1 !== ($v1 = $d_label())) $text($e0, $v1);
    if ($v2 !== ($v2 = !open)) $e2.hidden = $v2;
    if ($v3 !== ($v3 = `${$d_label()} for ${name}`)) $text($e2, $v3);
  };
  $flush();
  $e0.addEventListener("click", () => {
    (open = !open);
    $flush();
  });
  $e1.addEventListener("click", ($ev) => {
    add($ev);
    $flush();
  });
  const $next = ($props) => {
    ({ name, start = 0 } = $props);
    $flush();
  };
  return $next;
};

import { text as $text } from "stato:helper/reconcile";
export const $Like = ($root) => {
  const $next = () => {};
  let liked = false;
  let $v0 = $root;
  const $flush = () => {
    if ($v0 !== ($v0 = liked ? "Liked" : "Like")) $text($root, $v0);
  };
  $flush();
  $root.addEventListener("click", () => {
    (liked = !liked);
    $flush();
  });
  return $next;
};
