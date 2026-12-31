import { reconcile as $reconcile } from "stato:helper/reconcile";
import { $Money as $$Money } from "stato:part/input.tsx#Money";
import { $Note as $$Note, $on_Note } from "stato:part/input.tsx#Note";
import { $Like as $$Like, $on_Like } from "stato:part/input.tsx#Like";
import { push as $push, receive as $receive } from "stato:helper/props";
const money = (cents: number): string => (cents / 100).toFixed(2);

export function $Money($root) {
  const $e0 = $root.querySelector("[data-r=knsq0]");
  $receive($root, ([cents]) => {
    $e0.setAttribute("value", String(cents));
    ($e0.childNodes[1] || $e0.querySelector("br") ? $e0 : $e0.lastChild || $e0).textContent = money(cents);
  });
}

export function $Note($root) {
  const [$p0, name] = JSON.parse($root.dataset.p ?? $root.querySelector("[data-d]").textContent);
  let open = false;
  let count = $p0;
  let $dirty = 0;
  const $d_label = () => (`${name}: ${count}`);
  const add = () => {
    ($dirty |= 2, count += 1);
  };
  const $text = ($el, $value) => {
    ($el.childNodes[1] || $el.querySelector("br") ? $el : $el.lastChild || $el).textContent = $value;
  };
  const $one = ($n) => $root.querySelector("[data-r=pxod" + $n + "]");
  const $e0 = $one(0);
  const $e1 = $one(1);
  const $e2 = $one(2);
  const $flush = () => {
    const $mask = $dirty;
    $dirty = 0;
    if ($mask & 1) {
      $e0.ariaExpanded = open;
    }
    if ($mask & 2) {
      $text($e0, $d_label());
    }
    if ($mask & 1) {
      $e2.hidden = !open;
    }
    if ($mask & 2) {
      $text($e2, `${$d_label()} for ${name}`);
    }
  };
  $root.addEventListener("click", ($ev) => {
    const $hit = $ev.target.closest("[data-r=pxod0]");
    if ($hit) {
      (($dirty |= 1, open = !open));
      $flush();
    }
  });
  $e1.addEventListener("click", ($ev) => {
    add($ev);
    $flush();
  });
}

export function $Like($root) {
  let liked = false;
  const $flush = () => {
    ($root.childNodes[1] || $root.querySelector("br") ? $root : $root.lastChild || $root).textContent = liked ? "Liked" : "Like";
  };
  $root.addEventListener("click", () => {
    (liked = !liked);
    $flush();
  });
}

export function $Lines($root) {
  const [$p0] = JSON.parse($root.dataset.p ?? [...$root.querySelectorAll("[data-d]")].at(-1).textContent);
  let lines = $p0;
  const $e0 = $root.querySelector("[data-r=trre0]");
  const $t1 = $root.querySelector("[data-t=trre1]");
  const $e5 = $root.querySelector("[data-o=trre5]");
  const $k1 = (line) => line.id;
  const $fill1 = ($row) => {
    const $q = ($n) => $row.querySelector("[data-r=trre" + $n + "]");
    const $e2 = $q(2);
    const $e3 = $q(3);
    const $e4 = $q(4);
    let $f2, $f3, $f4;
    return (line) => {
      const $a2 = { note: "each", cents: line.cents };
      $f2 ? $f2($a2) : ($f2 = $$Money($e2, $a2));
      const $a3 = { name: line.name };
      $f3 ? $f3($a3) : ($f3 = $$Note($e3, $a3));
      const $a4 = {  };
      $f4 ? $f4($a4) : ($f4 = $$Like($e4, $a4));
    };
  };
  const $list1 = $reconcile($t1, () => lines, $k1, $fill1);
  $on_Note($t1.parentNode);
  $on_Like($t1.parentNode);
  const $flush = () => {
    $list1();
    $push($e5, [(lines.reduce((sum, { cents }) => sum + cents, 0))]);
  };
  $flush();
  $e0.addEventListener("click", () => {
    (lines = lines.toReversed());
    $flush();
  });
}
