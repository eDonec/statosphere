import { pause as $pause } from "stato:helper/pause";
export function $Lock($root) {
  let $u0;
  const $run = () => {
    {
      document.body.style.overflow = "hidden";
      $u0 = () => {
      document.body.style.overflow = "";
    };
    }
  };
  $run();
  $pause($root, ($on) => {
    if ($on) {
      $run();
    } else {
      $u0?.($u0 = undefined);
    }
  });
}

export function $Clock($root) {
  const [step] = JSON.parse($root.dataset.p);
  let ticks = 0;
  let $rv_latest;
  let $dirty = 0;
  let $busy, $off, $u2;
  let $rc_latest;
  const $rf_latest = async () => {
    $rc_latest?.abort();
    const $c = ($rc_latest = new AbortController());
    try {
      const $x = await (async () => step)({ signal: $c.signal });
      if ($c === $rc_latest) ($dirty |= 2, $rv_latest = $x);
    } catch {
      await 0;
    }
    if ($c === $rc_latest) {
      $rc_latest = undefined;
      $flush();
    }
  };
  const $text = ($el, $value) => {
    ($el.childNodes[1] || $el.querySelector("br") ? $el : $el.lastChild || $el).textContent = $value;
  };
  const $e0 = $root.querySelector("[data-r=snpj0]");
  const $e1 = $root.querySelector("[data-r=snpj1]");
  const $flush = () => {
    if ($busy) return;
    $busy = 1;
    try {
      do {
        const $mask = $dirty;
        $dirty = 0;
        if ($mask & 1) {
          $text($e0, ticks);
        }
        if ($mask & 2) {
          $text($e1, $rv_latest ?? 0);
        }
        if ($mask & ($off === undefined ? 16 : 0)) {
          $rf_latest();
        }
        if (!$off && $mask & 17) {
          document.title = String(ticks);
        }
        if (!$off && $mask & 17) {
          $u2?.($u2 = undefined);
          const timer = setInterval(() => $flush(((Object.is(ticks, ticks += step) || ($dirty |= 1)))), 1000);
          $u2 = () => clearInterval(timer);
        }
      } while ($dirty);
    } finally {
      $busy = 0;
    }
  };
  $dirty = 16;
  $flush();
  $pause($root, ($on) => {
    if ($on) {
      $dirty |= 16;
      $off &&= false;
    } else {
      $off = true;
      $u2?.($u2 = undefined);
    }
    $flush();
  });
}

export function $Dialog($root) {
  let open = false;
  const $e0 = $root.querySelector("[data-r=stji0]");
  const $t1 = $root.querySelector("[data-t=stji1]");
  const $e1 = $t1.content.firstElementChild;
  let $on1 = false;
  const $flush = () => {
    if (!!(open) !== $on1) ($on1 = !$on1) ? $t1.replaceWith($e1) : $e1.replaceWith($t1);
  };
  $e0.addEventListener("click", () => {
    (open = !open);
    $flush();
  });
}
