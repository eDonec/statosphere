export function $Events($root) {
  const [label] = JSON.parse($root.dataset.p ?? $root.querySelector("[data-d]").textContent);
  let n = 0;
  let last = "none";
  let $dirty = 0;
  function bump() {
    ($dirty |= 1, n += 1);
  }
  const describe = (value: number) => `${label}: ${value}`;
  const $e0 = $root.querySelector("[data-r=vowp0]");
  const $e1 = $root.querySelector("[data-r=vowp1]");
  const $e2 = $root.querySelector("[data-r=vowp2]");
  const $e3 = $root.querySelector("[data-r=vowp3]");
  const $e4 = $root.querySelector("[data-r=vowp4]");
  const $e7 = $root.querySelector("[data-r=vowp7]");
  const $e8 = $root.querySelector("[data-r=vowp8]");
  const $e9 = $root.querySelector("[data-r=vowp9]");
  const $e10 = $root.querySelector("[data-r=vowp10]");
  const $e11 = $root.querySelector("[data-r=vowp11]");
  const $flush = () => {
    const $mask = $dirty;
    $dirty = 0;
    if ($mask & 1) {
      $e0.textContent = describe(n);
    }
    if ($mask & 2) {
      $e1.textContent = last;
    }
  };
  $e2.addEventListener("dblclick", () => {
    (($dirty |= 1, n = 0));
    $flush();
  });
  $e3.addEventListener("focus", () => {
    (($dirty |= 2, last = "focus"));
    $flush();
  });
  $e4.addEventListener("click", (e) => {
    e.stopPropagation(); ($dirty |= 1, n += 1);
    $flush();
  });
  $root.addEventListener("click", ($ev) => {
    let $hit;
    if (($hit = $ev.target.closest("[data-r=vowp5]"))) {
      try {
        const e = $ev;
        ($dirty |= 1, n -= 1); ($dirty |= 2, last = $hit.title);
      } finally {
        $flush();
      }
    } else if (($hit = $ev.target.closest("[data-r=vowp6]"))) {
      (($dirty |= 2, last = "plain"));
      $flush();
    }
  });
  $e7.addEventListener("mousedown", () => {
    (($dirty |= 2, last = "section"));
    $flush();
  });
  $e8.addEventListener("mousedown", () => {
    (($dirty |= 2, last = "inner"));
    $flush();
  });
  $e9.addEventListener("pointerdown", () => {
    (($dirty |= 2, last = "capture"));
    $flush();
  }, true);
  $e10.addEventListener("click", ($ev) => {
    bump($ev);
    $flush();
  });
  $e11.addEventListener("keydown", ($ev) => {
    ((e) => { if (e.key !== "Enter") return; ($dirty |= 1, n += 10); })($ev);
    $flush();
  });
}

export function $Toggle($root) {
  let on = false;
  const $flush = () => {
    $root.ariaPressed = on;
  };
  $root.addEventListener("click", () => {
    (on = !on);
    $flush();
  });
}
