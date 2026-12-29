import { push as $push, receive as $receive } from "stato:helper/props";
export function $Button($root, $link = $root) {
  $receive($link, ([$l_title]) => {
    ($l_title) == null || ($l_title) === false ? $root.removeAttribute("title") : $root.setAttribute("title", ($l_title) === true ? "" : $l_title);
  });
  $root.addEventListener("click", ($ev) => {
    $link.$given?.onClick?.($ev);
  });
}

export function $FieldError($root) {
  $receive($root, ([$l_hidden]) => {
    $root.toggleAttribute("hidden", !!($l_hidden));
  });
}

export function $Press($root) {
  const $core = {};
  let times = 0;
  const $flush = ($v) => {
    $push($core, [`${times}`]);
    return $v;
  };
  $core.$given = {
    onClick: () => $flush((times += 1)),
  };
  $Button($root, $core);
}

export function $Filter($root) {
  let on = false;
  const $own = ($el) => $el.parentElement.closest("[data-c=avks]") === $root;
  const $e0 = [...$root.querySelectorAll("[data-o=avks0]")].find($own);
  const $e1 = [...$root.querySelectorAll("[data-o=avks1]")].find($own);
  const $e2 = [...$root.querySelectorAll("[data-o=avks2]")].find($own);
  const $flush = ($v) => {
    $push($e0, [on]);
    $push($e1, [!on]);
    $push($e2, [!on]);
    return $v;
  };
  $e0.$given = {
    onClick: () => $flush((on = !on)),
  };
}

export function $Badge$$1($root) {
  $receive($root, ([$l_aria_pressed]) => {
    $root.ariaPressed = ($l_aria_pressed) ?? null;
  });
  $root.addEventListener("click", ($ev) => {
    $root.$given?.onClick?.($ev);
  });
}

export function $Press$$1($root) {
  let times = 0;
  const $flush = () => {
    $root.setAttribute("title", `${times}`);
  };
  $root.addEventListener("click", () => {
    (times += 1);
    $flush();
  });
}
