import { push as $push, receive as $receive } from "stato:helper/props";
export function $Card($root) {
  const [$p0] = JSON.parse($root.dataset.p);
  let open = false;
  let name = $root;
  let visits = $p0;
  let $dirty = 2;
  const $text = ($el, $value) => {
    ($el.childNodes[1] || $el.querySelector("br") ? $el : $el.lastChild || $el).textContent = $value;
  };
  const $e0 = $root.querySelector("[data-r=sljv0]");
  const $e1 = $root.querySelector("[data-r=sljv1]");
  const $t2 = $root.querySelector("[data-t=sljv2]");
  const $e2 = $t2.content.firstElementChild;
  let $on2 = false;
  const $e3 = $e2.querySelector("[data-r=sljv3]");
  const $flush = () => {
    const $mask = $dirty;
    $dirty = 0;
    if ($mask & 1) {
      $e0.setAttribute("title", name.trim());
      $text($e0, (name.toUpperCase()));
    }
    if ($mask & 4) {
      $text($e1, open ? "Less" : "More");
    }
    let $m2 = $mask;
    if ($mask & 4) {
      if (!!(open) !== $on2) {
        $m2 = -1;
        ($on2 = !$on2) ? $t2.replaceWith($e2) : ($e2.replaceWith($t2), $t2.content.append($e2));
      }
    }
    if ($on2) {
      if ($m2 & 2) {
        $text($e3, visits.toFixed(0));
      }
    }
  };
  $receive($root, ([$n0, $n1]) => {
    Object.is(name, name = $n0) || ($dirty |= 1);
    Object.is(visits, visits = $n1) || ($dirty |= 2);
    $flush();
  });
  $e1.addEventListener("click", () => {
    (($dirty |= 4, open = !open));
    $flush();
  });
}

export function $Panel($root) {
  let hits = 0;
  const $own = ($el) => $el.closest("[data-c=rtlw]") === $root;
  const $e0 = [...$root.querySelectorAll("[data-r=rtlw0]")].find($own);
  const $flush = () => {
    ($e0.childNodes[1] ? $e0 : $e0.lastChild || $e0).textContent = hits;
  };
  $e0.addEventListener("click", () => {
    (hits += 1);
    $flush();
  });
}

export function $Account($root) {
  let user = null;
  let visits = 1;
  let $dirty = 0;
  const $t2 = $root.querySelector("[data-t=ucmu2]");
  const $e2 = $t2.content.firstElementChild;
  const $e3 = $root.querySelector("[data-r=ucmu3]");
  const $t3 = document.createElement("template");
  const $s2 = [[$e2, $t2], [$e3, $t3]];
  let $i2 = 1;
  const $t4 = $root.querySelector("[data-t=ucmu4]");
  const $e4 = $t4.content.firstElementChild;
  let $on4 = false;
  const $e5 = $e4.querySelectorAll("[data-r=ucmu5]");
  const $flush = () => {
    const $mask = $dirty;
    $dirty = 0;
    let $m2 = $mask;
    if ($mask & 1) {
      const $n2 = (user) ? 0 : 1;
      if ($n2 !== $i2) {
        $m2 = -1;
        $s2[$i2]?.[0].replaceWith($s2[$i2][1]);
        $i2 = $n2;
        $s2[$i2]?.[1].replaceWith($s2[$i2][0]);
      }
    }
    if ($i2 === 0) {
      if ($m2 & 3) {
        $push($e2, [user.name, visits]);
      }
    }
    if ($mask & 2) {
      if (!!(visits > 1) !== $on4) ($on4 = !$on4) ? $t4.replaceWith($e4) : $e4.replaceWith($t4);
      if ($on4) {
        $e5.forEach(($el) => {
          ($el.childNodes[1] ? $el : $el.lastChild || $el).textContent = visits;
        });
      }
    }
  };
  $root.addEventListener("click", ($ev) => {
    const $hit = $ev.target;
    if ($hit.closest("[data-r=ucmu0]")) {
      (($dirty |= 1, user = { name: "Ada " }));
      $flush();
    } else if ($hit.closest("[data-r=ucmu1]")) {
      (($dirty |= 2, visits += 1));
      $flush();
    }
  });
}
