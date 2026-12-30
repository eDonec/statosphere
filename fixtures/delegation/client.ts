export function $Events($root) {
  const [label] = JSON.parse($root.dataset.p ?? $root.querySelector("[data-d]").textContent);
  let n = 0;
  let last = "none";
  let $dirty = 0;
  function bump() {
    ($dirty |= 1, n += 1);
  }
  const describe = (value: number) => `${label}: ${value}`;
  const $text = ($el, $value) => {
    ($el.childNodes[1] || $el.querySelector("br") ? $el : $el.lastChild || $el).textContent = $value;
  };
  const $one = ($n) => $root.querySelector("[data-r=vowp" + $n + "]");
  const $e0 = $one(0);
  const $e1 = $one(1);
  const $e2 = $one(2);
  const $e3 = $one(3);
  const $e4 = $one(4);
  const $e7 = $one(7);
  const $e8 = $one(8);
  const $e9 = $one(9);
  const $e10 = $one(10);
  const $e11 = $one(11);
  const $flush = () => {
    const $mask = $dirty;
    $dirty = 0;
    if ($mask & 1) {
      $text($e0, describe(n));
    }
    if ($mask & 2) {
      $text($e1, last);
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
        ($dirty |= 1, n -= 1); ($dirty |= 2, last = $hit.title);
      } finally {
        $flush();
      }
    } else if ($ev.target.closest("[data-r=vowp6]")) {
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
