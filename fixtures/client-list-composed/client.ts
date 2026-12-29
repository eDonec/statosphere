import { reconcile as $reconcile, text as $text } from "stato:helper/reconcile";
import { push as $push, receive as $receive } from "stato:helper/props";
export function $Bubble($root, $link = $root) {
  let align = $root;
  let $l_title = $root;
  let $dirty = 0;
  const $flush = () => {
    const $mask = $dirty;
    $dirty = 0;
    if ($mask & 1) {
      $root.setAttribute("data-align", align);
    }
    if ($mask & 2) {
      ($l_title) == null || ($l_title) === false ? $root.removeAttribute("title") : $root.setAttribute("title", ($l_title) === true ? "" : $l_title);
    }
  };
  $receive($link, ([$n0 = "start", $n1]) => {
    Object.is(align, align = $n0) || ($dirty |= 1);
    Object.is($l_title, $l_title = $n1) || ($dirty |= 2);
    $flush();
  });
}

export function $Badge($root) {
  const $core = {};
  let text = $root;
  let $dirty = 0;
  const $e0 = $root.querySelectorAll("[data-r=wgdd0]");
  const $flush = () => {
    const $mask = $dirty;
    $dirty = 0;
    if ($mask & 1) {
      $e0.forEach(($el) => {
        ($el.childNodes[1] || !$el.textContent ? $el : $el.lastChild).textContent = text;
      });
    }
  };
  $receive($root, ([$n0]) => {
    Object.is(text, text = $n0) || ($dirty |= 1);
    $flush();
  });
  $Bubble($root, $core);
}

export function $Chat($root) {
  const [$p0] = JSON.parse($root.dataset.p ?? [...$root.querySelectorAll("[data-d]")].at(-1).textContent);
  let entries = $p0;
  let mine = "user";
  let $dirty = 0;
  const $own = ($el) => $el.closest("[data-c=volb]") === $root;
  const $t2 = [...$root.querySelectorAll("[data-t=volb2]")].find($own);
  const $t5 = [...$root.querySelectorAll("[data-t=volb5]")].find($own);
  const $k2 = (entry) => entry.id;
  const $fill2 = ($row) => {
    const $e4 = $row.querySelector("[data-r=volb4]");
    let $v2 = $row;
    return (entry, $n, $now) => {
      if ($now & 2) {
        $push($row, [entry.role === mine ? "end" : "start", entry.text]);
      }
      if ($now < 0) {
        if ($v2 !== ($v2 = entry.text)) $text($e4, $v2);
      }
    };
  };
  const $list2 = $reconcile($t2, () => entries, $k2, $fill2);
  const $k5 = (entry) => entry.id;
  const $fill5 = ($row) => {
    const $e6 = $row.querySelector("[data-r=volb6]");
    const $e7 = $row.querySelector("[data-r=volb7]");
    const $e8 = $row.querySelector("[data-o=volb8]");
    const $e9 = $row.querySelector("[data-r=volb9]");
    let $v0 = $row, $v1 = $row, $v3 = $row;
    return (entry, i) => {
      if ($v0 !== ($v0 = i)) $text($e6, $v0);
      if ($v1 !== ($v1 = entry.role)) $text($e7, $v1);
      $push($e8, [entry.text]);
      if ($v3 !== ($v3 = entry.text)) $text($e9, $v3);
    };
  };
  const $list5 = $reconcile($t5, () => entries, $k5, $fill5);
  const $flush = () => {
    const $mask = $dirty;
    $dirty = 0;
    if ($mask & 3) $list2($mask & 2, $mask & 1);
    if ($mask & 1) $list5();
  };
  $root.addEventListener("click", ($ev) => {
    let $hit;
    if (($hit = $ev.composedPath().find(($el) => $el.matches?.("[data-r=volb0]") && $own($el)))) {
      (($dirty |= 2, mine = "model"));
      $flush();
    } else if (($hit = $ev.composedPath().find(($el) => $el.matches?.("[data-r=volb1]") && $own($el)))) {
      (($dirty |= 1, entries = [...entries, { id: "z", role: "user", text: "New" }]));
      $flush();
    }
  });
}
