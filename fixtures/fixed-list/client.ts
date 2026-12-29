import { reconcile as $reconcile } from "stato:helper/reconcile";
import { $Item } from "stato:part/input.tsx#Item";
import { push as $push, receive as $receive } from "stato:helper/props";
export function $List($root) {
  const [$p0] = JSON.parse($root.dataset.p ?? [...$root.querySelectorAll("[data-d]")].at(-1).textContent);
  let items = $p0;
  let $dirty = 0;
  let $busy;
  const $t0 = $root.querySelector("[data-t=fysw0]");
  const $k0 = (item) => item;
  const $fill0 = ($row) => {
    const $e1 = $row.querySelector("[data-r=fysw1]");
    const $t2 = $row.querySelector("[data-t=fysw2]");
    const $e2 = $t2.content.firstChild || $t2.previousSibling;
    const $t3 = $row.querySelector("[data-t=fysw3]");
    const $e3 = $t3.content.firstChild || $t3.previousSibling;
    const $s2 = [[$e2, $t2], [$e3, $t3]];
    let $i2 = $s2.findIndex(([, $t]) => !$t.content.firstChild);
    let $f1;
    return (item) => {
      const $a1 = { text: item };
      $f1 ? $f1($a1) : ($f1 = $Item($e1, $a1));
      const $n2 = (item === "b") ? 0 : 1;
      if ($n2 !== $i2) {
        $s2[$i2]?.[1].content.append($s2[$i2][0]);
        $s2[$i2 = $n2]?.[1].before($s2[$i2][0]);
      }
    };
  };
  const $list0 = $reconcile($t0, () => items, $k0, $fill0);
  const $flush = () => {
    if ($busy) return;
    $busy = 1;
    try {
      do {
        const $mask = $dirty;
        $dirty = 0;
        if ($mask & 1) $list0(0);
      } while ($dirty);
    } finally {
      $busy = 0;
    }
  };
  $receive($root, ([$n0]) => {
    Object.is(items, items = $n0) || ($dirty |= 1);
    $flush();
  });
}

export function $Marked($root) {
  const [$p0, films, $o0] = JSON.parse($root.querySelector("[data-d]").textContent);
  let year = $p0;
  let $dirty = 0;
  const $e0 = $root.querySelectorAll("[data-r=dwtc0]");
  const $flush = () => {
    const $mask = $dirty;
    $dirty = 0;
    if ($mask & 1) {
      const $in0 = new Set(films.filter((film) => film.year > year).map(($i) => $e0[$o0[films.indexOf($i)]]));
      let $at0 = $e0[0]?.parentNode.firstElementChild;
      $e0.forEach(($el) => ($el.hidden = !$in0.has($el)));
      $in0.forEach(($el) => {
        while (!$in0.has($at0)) $at0 = $at0.nextElementSibling;
        if ($el !== $at0) $at0.before($el);
        $in0.delete($el);
      });
    }
    if ($mask & 1) {
      $e0.forEach(($el) => {
        const $p0_0 = +$el.dataset.v;
        $el.setAttribute("title", String($p0_0 + year));
      });
    }
  };
  $receive($root, ([$n0]) => {
    Object.is(year, year = $n0) || ($dirty |= 1);
    $flush();
  });
}

export function $Demo($root) {
  let items = ["a"];
  let year = 2000;
  let $dirty = 0;
  const $own = ($el) => $el.parentElement.closest("[data-c=mvoz]") === $root;
  const $e0 = [...$root.querySelectorAll("[data-r=mvoz0]")].find($own);
  const $e1 = [...$root.querySelectorAll("[data-o=mvoz1]")].find($own);
  const $e2 = [...$root.querySelectorAll("[data-o=mvoz2]")].find($own);
  const $flush = () => {
    const $mask = $dirty;
    $dirty = 0;
    if ($mask & 1) {
      $push($e1, [items]);
    }
    if ($mask & 2) {
      $push($e2, [year]);
    }
  };
  $e0.addEventListener("click", () => {
    try {
      ($dirty |= 1, items = [...items, "b"]); ($dirty |= 2, year++);
    } finally {
      $flush();
    }
  });
}
