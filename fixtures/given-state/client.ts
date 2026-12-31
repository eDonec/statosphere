import { push as $push, receive as $receive } from "stato:helper/props";
import { consume as $consume, provide as $provide } from "stato:helper/context";
import { store as $store } from "stato:helper/store";
export function $Popup($root) {
  let payload = null;
  const $own = ($el) => $el.parentElement.closest("[data-c=jcgf]") === $root;
  const $e0 = [...$root.querySelectorAll("[data-r=jcgf0]")].find($own);
  const $e1 = [...$root.querySelectorAll("[data-o=jcgf1]")].find($own);
  const $flush = ($v) => {
    $push($e1, [payload]);
    return $v;
  };
  $e1.$given = {
    onReset: () => $flush((payload = null)),
  };
  $e0.addEventListener("click", () => {
    (payload = "one");
    $flush();
  });
}

export function $Late($root) {
  let step = 1;
  const $own = ($el) => $el.parentElement.closest("[data-c=hlin]") === $root;
  const $e0 = [...$root.querySelectorAll("[data-o=hlin0]")].find($own);
  const $flush = () => {
    $push($e0, [step]);
  };
  $root.addEventListener("click", () => {
    (step += 1);
    $flush();
  });
}

export function $Sizes($root) {
  let size = "m";
  let $out = 0;
  const $flush = () => {
    if ($out & 1) {
      $out &= -2;
      $y0.forEach(($f) => $f !== $flush && $f());
    }
  };
  const $y0 = new Set([$flush]);
  $provide($root, {
    xbryux: $store({
      get size() { return size; },
      set size($v) { size = $v; },
    }, $y0),
  });
  $root.addEventListener("click", () => {
    (($out |= 1, size += "l"));
    $flush();
  });
}

export function $renderStep($root) {
  $receive($root, ([step], [$node = $root, $more] = $root.childNodes) => {
    ($more ? $root : $node).textContent = step;
  });
}

export function $Page($root) {
}

export function $Page$children($root) {
  let payload = $root;
  const context = $consume($root, "xbryux");
  const [, $y0] = context.$;
  let $z1 = $root;
  let $dirty = 0;
  const $own = ($el) => $el.closest("[data-c=oxcw]") === $root;
  const $e0 = [...$root.querySelectorAll("[data-r=oxcw0]")].find($own);
  const $e1 = [...$root.querySelectorAll("[data-r=oxcw1]")].find($own);
  const $flush = () => {
    Object.is($z1, $z1 = context.size) || ($dirty |= 2);
    const $mask = $dirty;
    $dirty = 0;
    if ($mask & 2) {
      $root.className = context.size;
    }
    if ($mask & 1) {
      ($e0.childNodes[1] || $e0.querySelector("br") ? $e0 : $e0.lastChild || $e0).textContent = payload ?? "none";
    }
  };
  $receive($root, ([$n0]) => {
    Object.is(payload, payload = $n0) || ($dirty |= 1);
    $flush();
  });
  $y0.add($flush);
  $flush();
  $e1.addEventListener("click", ($ev) => {
    $root.$given?.onReset?.($ev);
  });
}

export function $Popup$$1($root) {
  let payload = null;
  const $own = ($el) => $el.closest("[data-c=scaf]") === $root;
  const $e0 = [...$root.querySelectorAll("[data-r=scaf0]")].find($own);
  $e0.addEventListener("click", () => {
    (payload = "one");
  });
}
