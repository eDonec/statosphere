import { push as $push, receive as $receive } from "stato:helper/props";
export function $Badge($root) {
  $receive($root, ([count], [$node = $root, $more] = $root.childNodes) => {
    $root.hidden = count === 0;
    ($more ? $root : $node).textContent = count;
  });
}

export function $Stepper($root) {
  const [max] = JSON.parse($root.dataset.p);
  let count = 0;
  const $e0 = $root.querySelector("[data-r=hpkl0]");
  const $e1 = $root.querySelector("[data-o=hpkl1]");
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
  let $dirty = 0;
  let $live;
  const $text = ($el, $value) => {
    ($el.childNodes[1] || $el.querySelector("br") ? $el : $el.lastChild || $el).textContent = $value;
  };
  const $e0 = $root.querySelector("[data-r=dxjp0]");
  const $t1 = $root.querySelector("[data-t=dxjp1]");
  const $e1 = $t1.content.firstElementChild;
  let $on1 = false;
  const $flush = () => {
    const $mask = $dirty;
    $dirty = 0;
    if ($mask & 1) {
      $text($e0, $l_value);
    }
    let $m1 = $mask;
    if ($mask & 2) {
      if (!!(open) !== $on1) {
        $m1 = -1;
        ($on1 = !$on1) ? $t1.replaceWith($e1) : ($e1.replaceWith($t1), $t1.content.append($e1));
      }
    }
    if ($on1) {
      if ($m1 & 1) {
        $text($e1, $l_value * 2);
      }
    }
    if ($live && $mask & 5) {
      document.title = `${$l_value}${$p1}`;
    }
  };
  $receive($root, ([$n0]) => {
    Object.is($l_value, $l_value = $n0) || ($dirty |= 1);
    $flush();
  });
  $e0.addEventListener("click", () => {
    (($dirty |= 2, open = !open));
    $flush();
  });
  $dirty = $live = 4;
  $flush();
}

export function $Meters($root) {
  let size = 1;
  const $e0 = $root.querySelector("[data-r=uaqi0]");
  const $e1 = $root.querySelectorAll("[data-o=uaqi1]");
  const $flush = () => {
    $e1.forEach(($el) => {
      const $p1_0 = +$el.dataset.v;
      $push($el, [size + $p1_0]);
    });
  };
  $e0.addEventListener("click", () => {
    size++;
    $flush();
  });
}
