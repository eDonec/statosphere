import { push as $push, receive as $receive } from "stato:helper/props";
export function $Button($root, $link = $root) {
  $receive($link, ([$l_aria_expanded]) => {
    $root.ariaExpanded = ($l_aria_expanded) ?? null;
  });
  $root.addEventListener("click", ($ev) => {
    $link.$given?.onClick?.($ev);
  });
}

export function $Trigger($root) {
  const $core = {};
  let open = false;
  const $flush = ($v) => {
    $push($core, [open]);
    return $v;
  };
  $core.$given = {
    onClick: () => $flush((open = !open)),
  };
  $Button($root, $core);
}

export function $renderLink($root, $link = $root) {
  $receive($link, ([$l_aria_expanded]) => {
    $root.ariaExpanded = ($l_aria_expanded) ?? null;
  });
  $root.addEventListener("click", ($ev) => {
    $link.$given?.onClick?.($ev);
  });
}

export function $Bar($root) {
  let uses = 0;
  const $own = ($el) => $el.closest("[data-c=qfqa]") === $root;
  const $e0 = [...$root.querySelectorAll("[data-r=qfqa0]")].find($own);
  const $flush = () => {
    ($e0.childNodes[1] ? $e0 : $e0.lastChild || $e0).textContent = uses;
  };
  $e0.addEventListener("click", () => {
    (uses += 1);
    $flush();
  });
}

export function $Bar$render($root, $link = $root) {
  const [label] = JSON.parse(($link === $root ? $root.dataset.p : $root.getAttribute("data-p-khku")) ?? [...$root.querySelectorAll("[data-d]")].at(-1).textContent);
  let $l_aria_expanded = $root;
  let $dirty = 0;
  const $flush = () => {
    const $mask = $dirty;
    $dirty = 0;
    if ($mask & 1) {
      $root.ariaExpanded = ($l_aria_expanded) ?? null;
    }
  };
  $receive($link, ([$n0]) => {
    Object.is($l_aria_expanded, $l_aria_expanded = $n0) || ($dirty |= 1);
    $flush();
  });
  $root.addEventListener("focus", () => {
    console.log(label);
  });
  $root.addEventListener("click", ($ev) => {
    $link.$given?.onClick?.($ev);
  });
}

export function $Page$render($root, $link = $root) {
  $receive($link, ([$l_aria_expanded]) => {
    $root.ariaExpanded = ($l_aria_expanded) ?? null;
  });
  $root.addEventListener("click", ($ev) => {
    $link.$given?.onClick?.($ev);
  });
}

export function $Trigger$$1($root) {
  const $core = {};
  let open = false;
  const $flush = ($v) => {
    $push($core, [open]);
    return $v;
  };
  $core.$given = {
    onClick: () => $flush((open = !open)),
  };
  $Bar$render($root, $core);
}

export function $Trigger$$2($root) {
  const $core = {};
  let open = false;
  const $flush = ($v) => {
    $push($core, [open]);
    return $v;
  };
  $core.$given = {
    onClick: () => $flush((open = !open)),
  };
  $Page$render($root, $core);
}

export function $Trigger$$3($root) {
  const $core = {};
  let open = false;
  const $flush = ($v) => {
    $push($core, [open]);
    return $v;
  };
  $core.$given = {
    onClick: () => $flush((open = !open)),
  };
  $renderLink($root, $core);
}
