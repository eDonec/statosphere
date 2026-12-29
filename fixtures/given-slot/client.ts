import { push as $push, receive as $receive } from "stato:helper/props";
export function $Toggle($root) {
  const [$p0, $p1, $p2] = JSON.parse($root.dataset.p ?? [...$root.querySelectorAll("[data-d]")].at(-1).textContent);
  let on = false;
  let $l_aria_pressed_render = $p0;
  let $l_class_render = $p1;
  let $l_style_render = $p2;
  let $dirty = 0;
  const $flush = () => {
    const $mask = $dirty;
    $dirty = 0;
    if ($mask & 10) {
      { const $u = [$l_class_render, on ? "on" : "off"].filter(Boolean).join(" "); ($u ?? false) === false ? $root.removeAttribute("class") : $root.className = $u === true ? "" : $u; }
    }
    if ($mask & 12) {
      { const $u = [(($i) => { { const $u = on ? "red" : "blue"; ($u ?? false) === false ? $i.style.removeProperty("color") : $i.style.setProperty("color", $u); } return $i.style.cssText; })(new Image()), $l_style_render].filter(Boolean).join(";"); ($u ?? false) === false ? $root.removeAttribute("style") : $root.style.cssText = $u; }
    }
    if ($mask & 9) {
      $root.ariaPressed = (($l_aria_pressed_render ?? (on))) ?? null;
    }
  };
  $receive($root, ([$n0, $n1, $n2]) => {
    Object.is($l_aria_pressed_render, $l_aria_pressed_render = $n0) || ($dirty |= 1);
    Object.is($l_class_render, $l_class_render = $n1) || ($dirty |= 2);
    Object.is($l_style_render, $l_style_render = $n2) || ($dirty |= 4);
    $flush();
  });
  $root.addEventListener("click", (event) => {
    $root.$given?.["onClick/render"]?.(event);
    if (event.defaultPrevented) return;
    $root.$given?.onClick?.(event);
        ($dirty |= 8, on = !on);
    $flush();
  });
}

export function $Still($root) {
  $receive($root, ([$l_title_render]) => {
    ($l_title_render ?? false) === false ? $root.removeAttribute("title") : $root.setAttribute("title", $l_title_render === true ? "" : $l_title_render);
  });
}

export function $Look($root, $link = $root) {
  let $l_aria_pressed = $root;
  let $l_class = $root;
  let $l_style = $root;
  let $dirty = 0;
  const $flush = () => {
    const $mask = $dirty;
    $dirty = 0;
    if ($mask & 1) {
      $root.ariaPressed = ($l_aria_pressed) ?? null;
    }
    if ($mask & 2) {
      ($l_class ?? false) === false ? $root.removeAttribute("class") : $root.setAttribute("class", $l_class === true ? "" : $l_class);
    }
    if ($mask & 4) {
      ($l_style ?? false) === false ? $root.removeAttribute("style") : $root.setAttribute("style", $l_style === true ? "" : $l_style);
    }
  };
  $receive($link, ([$n0, $n1, $n2]) => {
    Object.is($l_aria_pressed, $l_aria_pressed = $n0) || ($dirty |= 1);
    Object.is($l_class, $l_class = $n1) || ($dirty |= 2);
    Object.is($l_style, $l_style = $n2) || ($dirty |= 4);
    $flush();
  });
  $root.addEventListener("click", ($ev) => {
    $link.$given?.onClick?.($ev);
  });
}

export function $Page($root) {
  let count = 0;
  const $own = ($el) => $el.parentElement.closest("[data-c=ynor]") === $root;
  const $e0 = [...$root.querySelectorAll("[data-o=ynor0]")].find($own);
  const $e1 = [...$root.querySelectorAll("[data-o=ynor1]")].find($own);
  const $flush = ($v) => {
    $push($e0, [void 0, [(count > 1) && "hot"].filter(Boolean).join(" "), (($i) => { { const $u = `${count}px`; ($u ?? false) === false ? $i.style.removeProperty("top") : $i.style.setProperty("top", $u); } return $i.style.cssText; })(new Image())]);
    $push($e1, [`${count}`]);
    return $v;
  };
  $e0.$given = {
    "onClick/render": () => $flush((count += 1)),
  };
}

export function $Toggle$$1($root) {
  const [$p0, $p1, $p2] = JSON.parse($root.dataset.p ?? [...$root.querySelectorAll("[data-d]")].at(-1).textContent);
  let on = false;
  let $l_aria_pressed_render = $p0;
  let $l_class_render = $p1;
  let $l_style_render = $p2;
  let $dirty = 0;
  const $flush = () => {
    const $mask = $dirty;
    $dirty = 0;
    if ($mask & 10) {
      { const $u = [$l_class_render, on ? "on" : "off"].filter(Boolean).join(" "); ($u ?? false) === false ? $root.removeAttribute("class") : $root.className = $u === true ? "" : $u; }
    }
    if ($mask & 12) {
      { const $u = [(($i) => { { const $u = on ? "red" : "blue"; ($u ?? false) === false ? $i.style.removeProperty("color") : $i.style.setProperty("color", $u); } return $i.style.cssText; })(new Image()), $l_style_render].filter(Boolean).join(";"); ($u ?? false) === false ? $root.removeAttribute("style") : $root.style.cssText = $u; }
    }
    if ($mask & 9) {
      $root.ariaPressed = (($l_aria_pressed_render ?? (on))) ?? null;
    }
  };
  $receive($root, ([$n0, $n1, $n2]) => {
    Object.is($l_aria_pressed_render, $l_aria_pressed_render = $n0) || ($dirty |= 1);
    Object.is($l_class_render, $l_class_render = $n1) || ($dirty |= 2);
    Object.is($l_style_render, $l_style_render = $n2) || ($dirty |= 4);
    $flush();
  });
  $root.addEventListener("click", (event) => {
    $root.$given?.["onClick/render"]?.(event);
    if (event.defaultPrevented) return;
    $root.$given?.onClick?.(event);
        ($dirty |= 8, on = !on);
    $flush();
  });
}

export function $Toggle$$2($root) {
  const $core = {};
  const [$p0, $p1, $p2] = JSON.parse($root.dataset.p);
  let on = false;
  let $l_aria_pressed_render = $p0;
  let $l_class_render = $p1;
  let $l_style_render = $p2;
  let $dirty = 0;
  const $flush = () => {
    const $mask = $dirty;
    $dirty = 0;
    if ($mask & 15) {
      $push($core, [($l_aria_pressed_render ?? (on)), [$l_class_render, on ? "on" : "off"].filter(Boolean).join(" "), [(($i) => { { const $u = on ? "red" : "blue"; ($u ?? false) === false ? $i.style.removeProperty("color") : $i.style.setProperty("color", $u); } return $i.style.cssText; })(new Image()), $l_style_render].filter(Boolean).join(";")]);
    }
  };
  $receive($root, ([$n0, $n1, $n2]) => {
    Object.is($l_aria_pressed_render, $l_aria_pressed_render = $n0) || ($dirty |= 1);
    Object.is($l_class_render, $l_class_render = $n1) || ($dirty |= 2);
    Object.is($l_style_render, $l_style_render = $n2) || ($dirty |= 4);
    $flush();
  });
  $core.$given = {
    onClick: ($ev) => {
      $root.$given?.["onClick/render"]?.($ev);
      if (!$ev.defaultPrevented) ((event) => {
        $root.$given?.onClick?.(event);
        ($dirty |= 8, on = !on); $flush();
      })?.($ev);
    },
  };
  $Look($root, $core);
}
