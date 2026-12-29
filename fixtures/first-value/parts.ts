import { text as $text } from "stato:helper/reconcile";
const $on = Symbol();
const $hear = ($ev) => {
  let $row;
  for (const $el of $ev.composedPath()) {
    if ($el[$on] === 0) return $el === $ev.currentTarget && $row?.[$ev.type]($ev);
    $row ??= $el[$on];
  }
};
export const $on_Entry = ($list) => {
  $list[$on] = 0;
  $list.addEventListener("click", $hear);
};
export const $Entry = ($root, $props) => {
  let { label, step } = $props;
  let first = label;
  let count = 0;
  const $e0 = $root.firstElementChild;
  const $e1 = $e0.nextElementSibling;
  let $v0 = $root, $v1 = $root, $v2 = $root;
  const $flush = () => {
    if ($v0 !== ($v0 = label)) $root.setAttribute("data-now", $v0);
    if ($v1 !== ($v1 = `${first} ${count}`)) $text($e0, $v1);
    if ($v2 !== ($v2 = first)) $text($e1, $v2);
  };
  $flush();
  $root[$on] = {
    click: ($ev) => {
      if ($e0.contains($ev.target)) {
        (count += step);
        $flush();
      }
    },
  };
  const $next = ($props) => {
    ({ label, step } = $props);
    $flush();
  };
  return $next;
};
