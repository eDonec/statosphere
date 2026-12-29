import { consume as $consume, provide as $provide } from "stato:helper/context";
import { scope as $scope } from "stato:helper/context-scopes";
import { store as $store } from "stato:helper/store";
export function $Root($root) {
  let open = false;
  let $dirty = 0;
  let $busy, $u0, $out = 0;
  const $flush = () => {
    if ($busy) return;
    $busy = 1;
    try {
      do {
        const $mask = $dirty;
        $dirty = 0;
        if ($mask & 3) {
          $u0?.($u0 = undefined);
          $u0 = (() => {
    if (!open) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") (Object.is(open, open = false) || ($dirty |= 1, $out |= 1)); $flush();
    };
    addEventListener("keydown", close);
    return () => removeEventListener("keydown", close);
  })();
        }
      } while ($dirty);
    } finally {
      $busy = 0;
      if ($out & 1) {
        $out &= -2;
        $y0.forEach(($f) => $f !== $flush && $f());
      }
    }
  };
  const $y0 = new Set([$flush]);
  $provide($root, {
    ubptfu: $store({
      get open() { return open; },
      set open($v) { Object.is(open, open = $v) || ($dirty |= 1); },
    }, $y0),
  });
  $dirty = 2;
  $flush();
}

export function $Trigger($root) {
  const menu = $consume($root, "ubptfu");
  const [$x0, $y0] = menu.$;
  let $out = 0;
  const $flush = () => {
    $root.ariaExpanded = menu.open;
    if ($out & 1) {
      $out &= -2;
      $y0.forEach(($f) => $f !== $flush && $f());
    }
  };
  $y0.add($flush);
  $flush();
  $root.addEventListener("click", () => {
    (($out |= 1, $x0.open = !menu.open));
    $flush();
  });
}

export function $Panel($root) {
  const menu = $consume($root, "ubptfu");
  const [, $y0] = menu.$;
  const $flush = () => {
    $root.toggleAttribute("hidden", !!(!menu.open));
  };
  $y0.add($flush);
  $flush();
}

export function $Named($root) {
  const [name] = JSON.parse($root.dataset.p);
  {
    document.title = name;
  }
}

export function $Toolbar($root) {
  let open = false;
  let count = 0;
  let $out = 0;
  const $own = ($el) => $scope($el, "gplk") === $root;
  const $e0 = [...$root.parentNode.querySelectorAll("[data-r=gplk0]")].find($own);
  const $flush = () => {
    ($e0.childNodes[1] ? $e0 : $e0.lastChild || $e0).textContent = count;
    if ($out & 1) {
      $out &= -2;
      $y0.forEach(($f) => $f !== $flush && $f());
    }
  };
  const $y0 = new Set([$flush]);
  $provide($root, {
    ubptfu: $store({
      get open() { return open; },
      set open($v) { open = $v; },
    }, $y0),
  });
  $root.parentNode.addEventListener("click", ($ev) => {
    let $hit;
    if (($hit = $ev.composedPath().find(($el) => $el.matches?.("[data-r=gplk0]") && $own($el)))) {
      (count += 1);
      $flush();
    } else if (($hit = $ev.composedPath().find(($el) => $el.matches?.("[data-r=gplk1]") && $own($el)))) {
      (($out |= 1, open = false));
      $flush();
    }
  });
}
