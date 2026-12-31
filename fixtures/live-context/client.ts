import { safeUrl as $safeUrl } from "stato:helper/safe-url";
import { consume as $consume, provide as $provide } from "stato:helper/context";
import { store as $store } from "stato:helper/store";
export function $Configurator($root) {
  let size = "m";
  let colour = "black";
  let $out = 0;
  const $own = ($el) => $el.closest("[data-c=ckyc]") === $root;
  const $e0 = [...$root.querySelectorAll("[data-r=ckyc0]")].find($own);
  const $e1 = [...$root.querySelectorAll("[data-r=ckyc1]")].find($own);
  const $flush = () => {
    ($e0.childNodes[1] || $e0.querySelector("br") ? $e0 : $e0.lastChild || $e0).textContent = `${size}, ${colour}`;
    if ($out & 1) {
      $out &= -2;
      $y0.forEach(($f) => $f !== $flush && $f());
    }
  };
  const $y0 = new Set([$flush]);
  $provide($root, {
    dpxlti: $store({
      get size() { return size; },
      set size($v) { size = $v; },
      get colour() { return colour; },
      set colour($v) { colour = $v; },
    }, $y0),
  });
  $e1.addEventListener("click", () => {
    try {
      ((($out |= 1, size = "m")), (($out |= 1, colour = "black")));
    } finally {
      $flush();
    }
  });
}

export function $SizePicker($root) {
  const config = $consume($root, "dpxlti");
  const [$x0, $y0] = config.$;
  let $out = 0;
  const $e0 = $root.querySelectorAll("[data-r=rpkj0]");
  const $flush = () => {
    $e0.forEach(($el) => {
      const size = $el.dataset.v;
      $el.ariaPressed = config.size === size;
    });
    if ($out & 1) {
      $out &= -2;
      $y0.forEach(($f) => $f !== $flush && $f());
    }
  };
  $y0.add($flush);
  $flush();
  $root.addEventListener("click", ($ev) => {
    const $hit = $ev.target.closest("[data-r=rpkj0]");
    if ($hit) {
      const size = $hit.dataset.v;
      (($out |= 1, $x0.size = size));
      $flush();
    }
  });
}

export function $Preview($root) {
  const config = $consume($root, "dpxlti");
  const [, $y0] = config.$;
  const $flush = () => {
    { const $u = $safeUrl(`/shirt-${config.colour}.png`, 1); $u === $root.getAttribute("src") || $root.setAttribute("src", $u); }
  };
  $y0.add($flush);
  $flush();
}
