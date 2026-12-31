import { push as $push, receive as $receive } from "stato:helper/props";
import { consume as $consume, provide as $provide } from "stato:helper/context";
export function $Progress($root) {
  const [$p0] = JSON.parse($root.dataset.p);
  let value = $p0;
  let $out = 0;
  const $flush = () => {
    if ($out & 1) {
      $out &= -2;
      $y0.forEach(($f) => $f());
    }
  };
  const $y0 = new Set();
  $provide($root, {
    qfqaof: {
      get value() { return value; },
      $: [, $y0],
    },
  });
  $receive($root, ([$n0]) => {
    Object.is(value, value = $n0) || ($out |= 1);
    $flush();
  });
}

export function $ProgressValue($root) {
  const [$p0, $p1] = JSON.parse($root.dataset.p);
  let look = $root;
  const bar = $p1 ?? $consume($root, "qfqaof");
  const $y0 = bar.$?.[1] ?? new Set();
  let $z1 = $root;
  let $dirty = 0;
  const $flush = () => {
    Object.is($z1, $z1 = bar.value) || ($dirty |= 2);
    const $mask = $dirty;
    $dirty = 0;
    if ($mask & 1) {
      (look ?? false) === false ? $root.removeAttribute("title") : $root.setAttribute("title", look === true ? "" : look);
    }
    if ($mask & 2) {
      if (!$p0) ($root.childNodes[1] ? $root : $root.lastChild || $root).textContent = bar.value;
    }
  };
  $receive($root, ([$n0]) => {
    Object.is(look, look = $n0) || ($dirty |= 1);
    $flush();
  });
  $y0.add($flush);
  $flush();
}

export function $Share($root) {
  const [$p0] = JSON.parse($root.dataset.p);
  $receive($root, ([value]) => {
    if (!$p0) ($root.childNodes[1] || $root.querySelector("br") ? $root : $root.lastChild || $root).textContent = (`${value}%`);
  });
}

export function $App($root) {
  let sent = 10;
  const $own = ($el) => ($el.parentElement?.closest("[data-c=ynor]") ?? $root) === $root;
  const $e0 = [...$root.querySelectorAll("[data-r=ynor0]")].find($own);
  const $e1 = [...$root.querySelectorAll("[data-o=ynor1]")].find($own);
  const $e2 = [...$root.querySelectorAll("[data-o=ynor2]")].filter($own);
  const $e3 = [...$root.querySelectorAll("[data-o=ynor3]")].filter($own);
  const $e4 = [...$root.querySelectorAll("[data-o=ynor4]")].find($own);
  const $t5 = [...$root.querySelectorAll("[data-t=ynor5]")].find($own);
  const $e5 = $t5.content.firstElementChild;
  let $on5 = false;
  const $flush = () => {
    $push($e1, [sent]);
    $e2.forEach(($el) => {
      $push($el, [`sent ${sent}`]);
    });
    $e3.forEach(($el) => {
      $push($el, [`beside ${sent}`]);
    });
    $push($e4, [sent]);
    if (!!(sent > 10) !== $on5) ($on5 = !$on5) ? $t5.replaceWith($e5) : $e5.replaceWith($t5);
  };
  $e0.addEventListener("click", () => {
    (sent += 10);
    $flush();
  });
}
