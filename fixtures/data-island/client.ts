export function $Note($root) {
  const [text] = JSON.parse($root.dataset.p ?? $root.querySelector("[data-d]").textContent);
  let copied = false;
  const $e0 = $root.querySelector("[data-r=pxod0]");
  const $flush = () => {
    $e0.disabled = copied;
  };
  $e0.addEventListener("click", () => {
    copied = text !== "";
    $flush();
  });
}

export function $Meter($root) {
  const [value] = JSON.parse($root.dataset.p);
  let shown = false;
  const $flush = () => {
    $root.ariaPressed = shown;
  };
  $root.addEventListener("click", () => {
    (shown = value > 1);
    $flush();
  });
}

export function $Picker($root) {
  const [names, $o0] = JSON.parse($root.querySelector("[data-d]").textContent);
  let picked = "b";
  let $dirty = 0;
  let $busy;
  const $e0 = $root.querySelectorAll("[data-r=ktcu0]");
  const $flush = () => {
    if ($busy) return;
    $busy = 1;
    try {
      do {
        const $mask = $dirty;
        $dirty = 0;
        if ($mask & 1) {
          const $in0 = new Set(names.filter((name) => name <= picked).map(($i) => $e0[$o0[names.indexOf($i)]]));
          let $at0 = $e0[0]?.parentNode.firstElementChild;
          $e0.forEach(($el) => ($el.hidden = !$in0.has($el)));
          $in0.forEach(($el) => {
            while (!$in0.has($at0)) $at0 = $at0.nextElementSibling;
            if ($el !== $at0) $at0.before($el);
            $in0.delete($el);
          });
        }
        if ($mask & 1) {
          $root.value = picked;
        }
      } while ($dirty);
    } finally {
      $busy = 0;
    }
  };
  const $sync = () => {
    if (picked !== (picked = $root.value)) $dirty |= 1;
    if ($dirty) $flush();
  };
  $sync();
  addEventListener("pageshow", $sync);
  $root.addEventListener("change", (e) => {
    (($dirty |= 1, picked = e.currentTarget.value));
    $flush();
  });
}
