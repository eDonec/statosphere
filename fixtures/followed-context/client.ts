import { push as $push, receive as $receive } from "stato:helper/props";
import { consume as $consume, provide as $provide } from "stato:helper/context";
export function $Progress($root) {
  const [$p0] = JSON.parse($root.dataset.p);
  let value = $p0;
  let $out = 0;
  const $flush = () => {
    $root.ariaValueNow = value;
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

export function $Percent($root) {
  const [$p0] = JSON.parse($root.dataset.p);
  const bar = $consume($root, "qfqaof");
  const [, $y0] = bar.$;
  let $out = 0;
  const $flush = () => {
    $out |= 2;
    if ($out & 2) {
      $out &= -3;
      $y1.forEach(($f) => $f());
    }
  };
  const $y1 = new Set();
  $provide($root, {
    jxhakv: {
      get percent() { return (bar.value / $p0) * 100; },
      $: [, $y1],
    },
  });
  $y0.add($flush);
  $flush();
}

export function $Value($root) {
  const share = $consume($root, "jxhakv");
  const [, $y0] = share.$;
  const $flush = () => {
    ($root.childNodes[1] ? $root : $root.lastChild || $root).textContent = share.percent;
  };
  $y0.add($flush);
  $flush();
}

export function $Log($root) {
  const [$p0] = JSON.parse($root.dataset.p);
  const bar = $p0 ?? $consume($root, "qfqaof");
  $root.addEventListener("click", () => {
    console.log(bar.value);
  });
}

export function $Demo($root) {
  let value = 13;
  const $own = ($el) => $el.parentElement.closest("[data-c=mvoz]") === $root;
  const $e0 = [...$root.querySelectorAll("[data-o=mvoz0]")].find($own);
  const $e1 = [...$root.querySelectorAll("[data-r=mvoz1]")].find($own);
  const $flush = () => {
    $push($e0, [value]);
  };
  $e1.addEventListener("click", () => {
    (value = 66);
    $flush();
  });
}
