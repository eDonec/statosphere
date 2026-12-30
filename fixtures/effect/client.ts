import { report } from "./report.ts";

export function $Clock($root) {
  const [limit] = JSON.parse($root.dataset.p);
  let n = 0;
  let status = "idle";
  let width = 0;
  let $dirty = 0;
  let $busy, $live, $u0, $u2, $old;
  const $d_double = () => (n * 2);
  const shown = () => `${$d_double()} of ${limit}`;
  const measure = (event: Event) => {
    (width += Number(event.type.length), $dirty |= 4);
  };
  const $w_measure = (...$args) => $flush(measure(...$args));
  const $text = ($el, $value) => {
    ($el.childNodes[1] || $el.querySelector("br") ? $el : $el.lastChild || $el).textContent = $value;
  };
  const $one = ($n) => $root.querySelector("[data-r=snpj" + $n + "]");
  const $e0 = $one(0);
  const $e1 = $one(1);
  const $e2 = $one(2);
  const $flush = ($v) => {
    if ($busy) return $v;
    $busy = 1;
    try {
      do {
        const $mask = $dirty;
        $dirty = 0;
        if ($mask & 1) {
          $text($e0, n);
        }
        if ($mask & 2) {
          $text($e1, status);
        }
        if ($mask & 4) {
          $text($e2, width);
        }
        if ($live && $mask & 9) {
          $u0?.($u0 = undefined);
          const line = `run ${shown()}`;
    report(line);
          $u0 = () => report(`clean ${line}`);
        }
        if ($live && $mask & 9) {
          if (n > limit) (Object.is(n, n = limit) || ($dirty |= 1));
        }
        if ($live && $mask & 10) {
          if (typeof $u2 === "function") $u2($u2 = undefined);
          $u2 = report(status);
        }
      } while ($dirty);
    } finally {
      $busy = 0;
    }
    return $v;
  };
  $root.addEventListener("click", ($ev) => {
    const $in = ($n) => $ev.target.closest("[data-r=snpj" + $n + "]");
    if ($in(3)) {
      ((Object.is(n, n += 1) || ($dirty |= 1)));
      $flush();
    } else if ($in(4)) {
      ((Object.is(n, n = 9) || ($dirty |= 1)));
      $flush();
    } else if ($in(5)) {
      [1, 2].forEach((by) => { (Object.is(n, n += by) || ($dirty |= 1)); $flush(); });
    } else if ($in(6)) {
      try {
        (Object.is(n, n += 1) || ($dirty |= 1)); throw new Error($e0.textContent ?? "");
      } finally {
        $flush();
      }
    } else if ($in(7)) {
      (async () => { try { (Object.is(status, status = "busy") || ($dirty |= 2)); await $flush(fetch("/late")); (Object.is(status, status = "done") || ($dirty |= 2)); } finally { $flush(); } })($ev);
    } else if ($in(8)) {
      (async () => { ($old = await Promise.resolve("got"), Object.is(status, status = $old) || ($dirty |= 2)); $flush(); })($ev);
    } else if ($in(9)) {
      removeEventListener("measure", $w_measure);
    }
  });
  {
    addEventListener("measure", $w_measure);
  }
  $dirty = $live = 8;
  $flush();
}

export function $Focus($root) {
  let open = false;
  let focused = 0;
  let $dirty = 0;
  let $busy;
  const $one = ($n) => $root.querySelector("[data-r=acva" + $n + "]");
  const $e0 = $one(0);
  const $e1 = $one(1);
  const $e2 = $one(2);
  const $flush = () => {
    if ($busy) return;
    $busy = 1;
    try {
      do {
        const $mask = $dirty;
        $dirty = 0;
        if ($mask & 2) {
          ($e2.childNodes[1] ? $e2 : $e2.lastChild || $e2).textContent = focused;
        }
        if ($mask & 5) {
          if (open) $e1.focus();
        }
      } while ($dirty);
    } finally {
      $busy = 0;
    }
  };
  $e0.addEventListener("click", () => {
    ((Object.is(open, open = true) || ($dirty |= 1)));
    $flush();
  });
  $e1.addEventListener("focus", () => {
    (($dirty |= 2, focused += 1));
    $flush();
  });
  $dirty = 4;
  $flush();
}
