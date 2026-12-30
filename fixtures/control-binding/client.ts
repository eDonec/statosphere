import { meet as $plain } from "stato:helper/early";
import { judge as $judge } from "stato:helper/early-hard";
const $meet = ($meetings, $later) => $plain($meetings, $later, $judge);
export function $Search($root) {
  let query = "";
  const $e0 = $root.querySelector("[data-r=sxxz0]");
  const $e1 = $root.querySelector("[data-r=sxxz1]");
  const $flush = () => {
    $e0.value = query;
    ($e1.childNodes[1] || $e1.querySelector("br") ? $e1 : $e1.lastChild || $e1).textContent = query;
  };
  const $sync = () => {
    if (query !== (query = $e0.value)) $flush();
  };
  $sync();
  addEventListener("pageshow", $sync);
  $e0.addEventListener("input", (e) => {
    (query = e.currentTarget.value);
    $flush();
  });
}

export function $Order($root) {
  let size = "m";
  let count = 1;
  let gift = true;
  let note = "\nSecond line";
  let plan = "free";
  let extra = "";
  let max = 9;
  let $dirty = 0;
  let $busy, $live;
  const $one = ($n) => $root.querySelector("[data-r=cfcm" + $n + "]");
  const $e0 = $one(0);
  const $e1 = $one(1);
  const $e2 = $one(2);
  const $e3 = $root.querySelector("[data-r=cfcm3]");
  const $t3 = document.createElement("template");
  let $on3 = true;
  const $e4 = $root.querySelectorAll("[data-r=cfcm4]");
  const $e5 = $one(5);
  const $e6 = $one(6);
  const $e7 = $one(7);
  const $e8 = $one(8);
  const $flush = () => {
    if ($busy) return;
    $busy = 1;
    try {
      do {
        const $mask = $dirty;
        $dirty = 0;
        if ($mask & 1) {
          $e0.value = size;
        }
        if ($mask & 64) {
          $e1.setAttribute("max", max);
        }
        if ($mask & 2) {
          Object.is(+$e1.value, count) || ($e1.value = count);
        }
        if ($mask & 4) {
          $e2.checked = gift;
        }
        let $m3 = $mask;
        if ($mask & 4) {
          if (!!(gift) !== $on3) {
            $m3 = -1;
            ($on3 = !$on3) ? $t3.replaceWith($e3) : $e3.replaceWith($t3);
          }
        }
        if ($on3) {
          if ($m3 & 264) {
            $e3.value = note;
          }
        }
        if ($mask & 272) {
          $e4.forEach(($el) => {
            const name = $el.dataset.v;
            $el.checked = plan === name;
          });
        }
        if ($mask & 32) {
          $e5.value = extra;
        }
        if ($mask & 288) {
          $e6.value = extra;
        }
        if ($mask & 16) {
          $e8.value = plan;
        }
        if ($live && $mask & 131) {
          document.title = `${count} x ${size}`;
        }
      } while ($dirty);
    } finally {
      $busy = 0;
    }
  };
  const $h3 = ($ev) => {
    (($dirty |= 8, note = $ev.currentTarget.value));
    $flush();
  };
  const $h4 = ($ev) => {
    const name = $ev.currentTarget.dataset.v;
    (($dirty |= 16, plan = name));
    $flush();
  };
  const $sync = () => {
    if (size !== (size = $e0.value)) $dirty |= 1;
    if (count !== (count = +$e1.value)) $dirty |= 2;
    if (gift !== (gift = $e2.checked)) $dirty |= 4;
    if (extra !== (extra = $e5.value)) $dirty |= 32;
    if ($meet(() => [
      ...Array.from($on3 ? [$e3] : [], ($el) => {
        return [$el, note, ["input", $h3]];
      }),
      ...Array.from($e4, ($el) => {
        const name = $el.dataset.v;
        return [$el, plan === name, ["change", $h4]];
      }),
    ], () => $flush($dirty |= 256))) $dirty &= -257;
    else $dirty |= 256;
    $flush();
  };
  $sync();
  addEventListener("pageshow", $sync);
  $root.addEventListener("change", ($ev) => {
    let $hit;
    if (($hit = $ev.target.closest("[data-r=cfcm0]"))) {
      ((Object.is(size, size = $hit.value) || ($dirty |= 1)));
      $flush();
    } else if (($hit = $ev.target.closest("[data-r=cfcm2]"))) {
      (($dirty |= 4, gift = $hit.checked));
      $flush();
    }
  });
  $root.addEventListener("input", ($ev) => {
    const $hit = $ev.target.closest("[data-r=cfcm1]");
    if ($hit) {
      ((Object.is(count, count = +$hit.value) || ($dirty |= 2)));
      $flush();
    }
  });
  $e3.addEventListener("input", $h3);
  $e4.forEach(($el) => $el.addEventListener("change", $h4));
  $e7.addEventListener("click", () => {
    ($dirty |= 32, extra = ""); ($dirty |= 64, max = 5);
    $flush();
  });
  $dirty = $live = 128;
  $flush();
}
