import { push as $push, receive as $receive } from "stato:helper/props";
import { consume as $consume, provide as $provide } from "stato:helper/context";
let made = 0;
const next = (): string => `field-${made++}`;

export function $Field($root) {
  const [[$p0]] = JSON.parse($root.dataset.p ?? $root.querySelector("[data-d]").textContent);
  let id = $p0;
  let $dirty = 0;
  let $c_own, $k0_own;
  const $d_own = () => ((Object.is($k0_own, $k0_own = id)) && $c_own || ($c_own = [id ?? next()]))[0];
  const $e0 = $root.querySelector("[data-r=bick0]");
  const $e1 = $root.querySelector("[data-r=bick1]");
  const $flush = () => {
    const $mask = $dirty;
    $dirty = 0;
    if ($mask & 1) {
      $e0.setAttribute("for", $d_own());
      $e1.setAttribute("id", $d_own());
    }
  };
  $receive($root, ([$n0]) => {
    Object.is(id, id = $n0) || ($dirty |= 1);
    $flush();
  });
}

export function $Read($root) {
  const [label, $p1] = JSON.parse($root.dataset.p);
  let log = "";
  const Size = $p1 ?? $consume($root, "xbryux");
  const $y0 = Size.$?.[1] ?? new Set();
  let $z1 = $root;
  let $dirty = 0;
  let $c_shown, $k0_shown;
  const $d_shown = () => ((Object.is($k0_shown, $k0_shown = Size?.size)) && $c_shown || ($c_shown = [label.repeat(Size.size)]))[0];
  const $flush = () => {
    Object.is($z1, $z1 = Size.size) || ($dirty |= 2);
    const $mask = $dirty;
    $dirty = 0;
    if ($mask & 2) {
      $root.setAttribute("title", $d_shown());
    }
    if ($mask & 1) {
      ($root.childNodes[1] || $root.querySelector("br") ? $root : $root.lastChild || $root).textContent = log;
    }
  };
  $y0.add($flush);
  $flush();
  $root.addEventListener("click", () => {
    (($dirty |= 1, log = $d_shown()));
    $flush();
  });
}

export function $Form($root) {
  let id;
  let size = 1;
  let $out = 0;
  const $own = ($el) => $el.parentElement.closest("[data-c=tegc]") === $root;
  const $e0 = [...$root.querySelectorAll("[data-r=tegc0]")].find($own);
  const $e1 = [...$root.querySelectorAll("[data-o=tegc1]")].find($own);
  const $flush = () => {
    $push($e1, [id]);
    if ($out & 1) {
      $out &= -2;
      $y0.forEach(($f) => $f());
    }
  };
  const $y0 = new Set();
  $provide($root, {
    xbryux: {
      get size() { return size; },
      $: [, $y0],
    },
  });
  $e0.addEventListener("click", () => {
    try {
      id = "given";
          ($out |= 1, size += 1);
    } finally {
      $flush();
    }
  });
}
