import { push as $push, receive as $receive } from "stato:helper/props";
import { consume as $consume, provide as $provide } from "stato:helper/context";
import { scope as $scope } from "stato:helper/context-scopes";
import { store as $store } from "stato:helper/store";
export function $Root($root) {
  const [$p0, size] = JSON.parse($root.dataset.p);
  let open = $p0;
  let $out = 0;
  const $d_label = () => (open ? "Close" : "Open");
  const toggle = () => $root.$given?.onOpenChange?.(!open);
  const $flush = () => {
    if ($out & 1) {
      $out &= -2;
      $y0.forEach(($f) => $f());
    }
  };
  const $y0 = new Set();
  $provide($root, {
    ubptfu: {
      get open() { return open; },
      get size() { return size; },
      get label() { return $d_label(); },
      get onOpenChange() { return $root.$given?.onOpenChange; },
      get toggle() { return toggle; },
      $: [, $y0],
    },
  });
  $receive($root, ([$n0]) => {
    Object.is(open, open = $n0) || ($out |= 1);
    $flush();
  });
}

export function $Trigger($root) {
  const menu = $consume($root, "ubptfu");
  const [, $y0] = menu.$;
  let $z0 = $root;
  let $z1 = $root;
  let $z3 = $root;
  let $dirty = 0;
  const $flush = () => {
    Object.is($z0, $z0 = menu.open) || ($dirty |= 1);
    Object.is($z1, $z1 = menu.size) || ($dirty |= 2);
    Object.is($z3, $z3 = menu.label) || ($dirty |= 8);
    const $mask = $dirty;
    $dirty = 0;
    if ($mask & 1) {
      $root.ariaExpanded = menu.open;
    }
    if ($mask & 2) {
      $root.setAttribute("data-size", menu.size);
    }
    if ($mask & 8) {
      ($root.childNodes[1] || $root.querySelector("br") ? $root : $root.lastChild || $root).textContent = menu.label;
    }
  };
  $y0.add($flush);
  $flush();
  $root.addEventListener("click", () => {
    menu.onOpenChange?.(!menu.open);
  });
}

export function $Counted($root) {
  let open = false;
  let count = 1;
  let $out = 0;
  const $own = ($el) => $el.closest("[data-c=bowv]") === $root;
  const $e0 = [...$root.querySelectorAll("[data-r=bowv0]")].find($own);
  const $flush = ($v) => {
    ($e0.childNodes[1] ? $e0 : $e0.lastChild || $e0).textContent = count;
    if ($out & 1) {
      $out &= -2;
      $y0.forEach(($f) => $f !== $flush && $f());
    }
    return $v;
  };
  const $y0 = new Set([$flush]);
  $provide($root, {
    ubptfu: $store({
      get open() { return open; },
      set open($v) { open = $v; },
      get size() { return "s"; },
      get label() { return `${count * 2}`; },
      get toggle() { return () => $flush((($out |= 1, count += 1))); },
    }, $y0),
  });
  $e0.addEventListener("click", () => {
    (($out |= 1, open = !open));
    $flush();
  });
}

export function $Demo($root) {
  let open = false;
  const $own = ($el) => $el.parentElement.closest("[data-c=mvoz]") === $root;
  const $e0 = [...$root.querySelectorAll("[data-o=mvoz0]")].find($own);
  const $e1 = [...$root.querySelectorAll("[data-r=mvoz1]")].find($own);
  const $flush = ($v) => {
    $push($e0, [open]);
    ($e1.childNodes[1] || $e1.querySelector("br") ? $e1 : $e1.lastChild || $e1).textContent = String(open);
    return $v;
  };
  $e0.$given = {
    onOpenChange: (next) => $flush((open = next)),
  };
}
