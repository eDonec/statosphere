export function $Search($root) {
  let query = "";
  const $e0 = $root.querySelector("[data-r=sxxz0]");
  const $e1 = $root.querySelector("[data-r=sxxz1]");
  const $flush = () => {
    $e0.value = query;
    $e1.textContent = query;
  };
  const $late = query !== (query = $e0.value);
  $e0.addEventListener("input", (e) => {
    (query = e.currentTarget.value);
    $flush();
  });
  if ($late) $flush();
}

export function $Order($root) {
  let size = "m";
  let count = 1;
  let gift = true;
  let note = "\nSecond line";
  let plan = "free";
  let extra = "";
  let max = 9;
  let $dirty = 56;
  let $busy;
  const $e0 = $root.querySelector("[data-r=cfcm0]");
  const $e1 = $root.querySelector("[data-r=cfcm1]");
  const $e2 = $root.querySelector("[data-r=cfcm2]");
  const $e3 = $root.querySelector("[data-r=cfcm3]");
  const $t3 = document.createElement("template");
  let $on3 = true;
  const $e4 = $root.querySelectorAll("[data-r=cfcm4]");
  const $e5 = $root.querySelector("[data-r=cfcm5]");
  const $e6 = $root.querySelector("[data-r=cfcm6]");
  const $e7 = $root.querySelector("[data-r=cfcm7]");
  const $e8 = $root.querySelector("[data-r=cfcm8]");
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
          +$e1.value === (count) || ($e1.value = count);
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
          if ($m3 & 8) {
            $e3.value = note;
          }
        }
        if ($mask & 16) {
          $e4.forEach(($el) => {
            const name = $el.dataset.v;
            $el.checked = plan === name;
          });
        }
        if ($mask & 32) {
          $e5.value = extra;
          $e6.value = extra;
        }
        if ($mask & 16) {
          $e8.value = plan;
        }
        if ($mask & 131) {
          document.title = `${count} x ${size}`;
        }
      } while ($dirty);
    } finally {
      $busy = 0;
    }
  };
  if (size !== (size = $e0.value)) $dirty |= 1;
  if (count !== (count = +$e1.value)) $dirty |= 2;
  if (gift !== (gift = $e2.checked)) $dirty |= 4;
  if (extra !== (extra = $e5.value)) $dirty |= 32;
  $root.addEventListener("change", ($ev) => {
    let $hit;
    if (($hit = $ev.target.closest("[data-r=cfcm0]"))) {
      const e = $ev;
      ((Object.is(size, size = $hit.value) || ($dirty |= 1)));
      $flush();
    } else if (($hit = $ev.target.closest("[data-r=cfcm2]"))) {
      const e = $ev;
      (($dirty |= 4, gift = $hit.checked));
      $flush();
    } else if (($hit = $ev.target.closest("[data-r=cfcm4]"))) {
      const name = $hit.dataset.v;
      (($dirty |= 16, plan = name));
      $flush();
    }
  });
  $root.addEventListener("input", ($ev) => {
    let $hit;
    if (($hit = $ev.target.closest("[data-r=cfcm1]"))) {
      const e = $ev;
      ((Object.is(count, count = +$hit.value) || ($dirty |= 2)));
      $flush();
    } else if (($hit = $ev.target.closest("[data-r=cfcm3]"))) {
      const e = $ev;
      (($dirty |= 8, note = $hit.value));
      $flush();
    }
  });
  $e7.addEventListener("click", () => {
    try {
      ($dirty |= 32, extra = ""); ($dirty |= 64, max = 5);
    } finally {
      $flush();
    }
  });
  $dirty |= 128;
  $flush();
}
