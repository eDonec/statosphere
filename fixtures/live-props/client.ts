import { push as $push, receive as $receive } from "stato:helper/props";
export function $Badge($root) {
  $receive($root, ([count]) => {
    $root.hidden = count === 0;
    $root.textContent = count;
  });
}

export function $Stepper($root) {
  const [max] = JSON.parse($root.dataset.p);
  let count = 0;
  const $own = ($el) => $el.parentElement.closest("[data-c=hpkl]") === $root;
  const $e0 = [...$root.querySelectorAll("[data-r=hpkl0]")].find($own);
  const $e1 = [...$root.querySelectorAll("[data-o=hpkl1]")].find($own);
  const $flush = () => {
    $push($e1, [count]);
  };
  $e0.addEventListener("click", () => {
    (count = Math.min(count + 1, max));
    $flush();
  });
}

export function $Meter($root) {
  const [$p0, $p1] = JSON.parse($root.dataset.p ?? $root.querySelector("[data-d]").textContent);
  let open = false;
  let $l_value = $p0;
  let $l_unit = $p1;
  let $dirty = 0;
  let $live;
  const $e0 = $root.querySelector("[data-r=dxjp0]");
  const $t1 = $root.querySelector("[data-t=dxjp1]");
  const $e1 = $t1.content.firstElementChild;
  let $on1 = false;
  const $flush = () => {
    const $mask = $dirty;
    $dirty = 0;
    if ($mask & 1) {
      $e0.textContent = $l_value;
    }
    let $m1 = $mask;
    if ($mask & 4) {
      if (!!(open) !== $on1) {
        $m1 = -1;
        ($on1 = !$on1) ? $t1.replaceWith($e1) : $e1.replaceWith($t1);
      }
    }
    if ($on1) {
      if ($m1 & 1) {
        $e1.textContent = $l_value * 2;
      }
    }
    if ($live && $mask & 11) {
      document.title = `${$l_value}${$l_unit}`;
    }
  };
  $receive($root, ([$n0, $n1]) => {
    Object.is($l_value, $l_value = $n0) || ($dirty |= 1);
    Object.is($l_unit, $l_unit = $n1) || ($dirty |= 2);
    $flush();
  });
  $e0.addEventListener("click", () => {
    (($dirty |= 4, open = !open));
    $flush();
  });
  $dirty = $live = 8;
  $flush();
}

export function $Meters($root) {
  let size = 1;
  const $own = ($el) => $el.parentElement.closest("[data-c=uaqi]") === $root;
  const $e0 = [...$root.querySelectorAll("[data-r=uaqi0]")].find($own);
  const $e1 = [...$root.querySelectorAll("[data-o=uaqi1]")].filter($own);
  const $flush = () => {
    $e1.forEach(($el) => {
      const $p1_0 = +$el.dataset.v;
      $push($el, [size + $p1_0, "px"]);
    });
  };
  $e0.addEventListener("click", () => {
    size++;
    $flush();
  });
}
