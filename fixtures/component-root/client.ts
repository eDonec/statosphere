import { push as $push, receive as $receive } from "stato:helper/props";
export function $Panel($root, $link = $root) {
  let hits = 0;
  let open = $root;
  let $dirty = 0;
  const $own = ($el) => $el.closest("[data-c=rtlw],[data-b~=rtlw]") === $root;
  const $e0 = [...$root.querySelectorAll("[data-r=rtlw0]")].find($own);
  const $e1 = [...$root.querySelectorAll("[data-r=rtlw1]")].find($own);
  const $flush = () => {
    const $mask = $dirty;
    $dirty = 0;
    if ($mask & 1) {
      $root.ariaExpanded = open;
    }
    if ($mask & 2) {
      ($e1.childNodes[1] ? $e1 : $e1.lastChild || $e1).textContent = hits;
    }
  };
  $receive($link, ([$n0]) => {
    Object.is(open, open = $n0) || ($dirty |= 1);
    $flush();
  });
  $e0.addEventListener("click", () => {
    try {
      ($dirty |= 2, hits += 1); $link.$given?.onToggle();
    } finally {
      $flush();
    }
  });
}

export function $Drawer($root) {
  const $core = {};
  const [$p0] = JSON.parse($root.dataset.p);
  let open = $p0;
  const $e0 = $root.querySelectorAll("[data-r=daay0]");
  const $flush = ($v) => {
    $push($core, [open]);
    $e0.forEach(($el) => {
      $el.toggleAttribute("hidden", !!(!open));
    });
    return $v;
  };
  $core.$given = {
    onToggle: () => $flush((open = !open)),
  };
  $Panel($root, $core);
}

export function $Watched($root) {
  const [label] = JSON.parse($root.dataset.p);
  {
    addEventListener("resize", () => console.log(label));
  }
}
