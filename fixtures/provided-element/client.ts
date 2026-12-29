import { consume as $consume, provide as $provide } from "stato:helper/context";
import { store as $store } from "stato:helper/store";
export function $TabGroup($root) {
  const [$p0, first] = JSON.parse($root.dataset.p ?? [...$root.querySelectorAll("[data-d]")].at(-1).textContent);
  let tab = $p0;
  let $out = 0;
  const $own = ($el) => $el.closest("[data-c=uokf]") === $root;
  const $e0 = [...$root.querySelectorAll("[data-r=uokf0]")].find($own);
  const $flush = () => {
    $root.setAttribute("data-tab", tab);
    if ($out & 1) {
      $out &= -2;
      $y0.forEach(($f) => $f !== $flush && $f());
    }
  };
  const $y0 = new Set([$flush]);
  $provide($root, {
    dyurzr: $store({
      get tab() { return tab; },
      set tab($v) { tab = $v; },
    }, $y0),
  });
  $e0.addEventListener("click", () => {
    (($out |= 1, tab = first));
    $flush();
  });
}

export function $Tab($root) {
  const [name] = JSON.parse($root.dataset.p ?? $root.querySelector("[data-d]").textContent);
  const tabs = $consume($root, "dyurzr");
  const [$x0, $y0] = tabs.$;
  let $out = 0;
  const $flush = () => {
    $root.ariaSelected = tabs.tab === name;
    if ($out & 1) {
      $out &= -2;
      $y0.forEach(($f) => $f !== $flush && $f());
    }
  };
  $y0.add($flush);
  $flush();
  $root.addEventListener("click", () => {
    (($out |= 1, $x0.tab = name));
    $flush();
  });
}
