import { reconcile as $reconcile } from "stato:helper/reconcile";
import { push as $push, receive as $receive } from "stato:helper/props";
import { drop as $drop } from "stato:helper/rows";
import { consume as $consume, provide as $provide } from "stato:helper/context";
const upper = (one: Country): string => one.name.toUpperCase();

export function $List($root) {
  const $y0 = new Set();
  $provide($root, {
    kknhmq: {
      get textOf() { return $root.$given?.textOf; },
      $: [, $y0],
    },
  });
}

export function $Row($root) {
  const [$p0, picked, $p2] = JSON.parse($root.dataset.p);
  let value = $p0;
  const Root = $p2 ?? $consume($root, "kknhmq");
  const $y0 = Root.$?.[1] ?? new Set();
  let $z1 = $root;
  let $dirty = 1;
  const $flush = () => {
    Object.is($z1, $z1 = Root.textOf) || ($dirty |= 2);
    const $mask = $dirty;
    $dirty = 0;
    if ($mask & 1) {
      $root.ariaSelected = value.code === picked;
    }
    if ($mask & 3) {
      ($root.childNodes[1] || $root.querySelector("br") ? $root : $root.lastChild || $root).textContent = Root.textOf ? Root.textOf(value) : value.code;
    }
  };
  $receive($root, ([$n0]) => {
    Object.is(value, value = $n0) || ($dirty |= 1);
    $flush();
  });
  $y0.add($flush);
  $flush();
  $root.$end = () => {
    $y0.delete($flush);
  };
}

export function $Badge($root) {
  $receive($root, ([value]) => {
    ($root.childNodes[1] || $root.querySelector("br") ? $root : $root.lastChild || $root).textContent = $root.$given?.textOf ? $root.$given?.textOf(value) : value.code;
  });
}

export function $Page($root) {
  const [mark] = JSON.parse($root.dataset.p ?? [...$root.querySelectorAll("[data-d]")].at(-1).textContent);
  let rows = [{ code: "US", name: "United States" }];
  let first = { code: "CA", name: "Canada" };
  let $dirty = 0;
  const $own = ($el) => $el.parentElement.closest("[data-c=ynor]") === $root;
  const $e0 = [...$root.querySelectorAll("[data-r=ynor0]")].find($own);
  const $e1 = [...$root.querySelectorAll("[data-o=ynor1]")].find($own);
  const $t2 = [...$root.querySelectorAll("[data-t=ynor2]")].filter($own);
  const $e4 = [...$root.querySelectorAll("[data-o=ynor4]")].find($own);
  const $e5 = [...$root.querySelectorAll("[data-o=ynor5]")].find($own);
  const $k2 = (one) => one.code;
  const $w2 = new Set();
  const $fill2 = ($row) => {
    $w2.add($row);
    return (one) => {
      $push($row, [one]);
    };
  };
  const $list2 = new Map(Array.from($t2, ($t) => [$t, $reconcile($t, () => rows, $k2, $fill2, 1)]));
  const $flush = () => {
    const $mask = $dirty;
    $dirty = 0;
    if ($mask & 1) {
      $t2.forEach(($t) => $list2.get($t)(0));
      $w2.forEach(($r) => $r.parentNode || ($w2.delete($r), $drop($r)));
    }
    if ($mask & 2) {
      $push($e4, [first]);
      $push($e5, [first]);
    }
  };
  $e1.$given = {
    textOf: (one) => mark + one.name,
  };
  $e4.$given = {
    textOf: upper,
  };
  $e0.addEventListener("click", () => {
    ($dirty |= 1, rows = [...rows, first]);
          ($dirty |= 2, first = { code: "FR", name: "France" });
    $flush();
  });
}
