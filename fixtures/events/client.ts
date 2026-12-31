import { report } from "./report.ts";

export function $Picture($root) {
  let status = "waiting";
  let $dirty = 0;
  let $busy, $live;
  function failed(e: Event) {
    report(`${e.type} ${e.target === e.currentTarget}`);
    (Object.is(status, status = "broken") || ($dirty |= 1));
  }
  const $e0 = $root.querySelector("[data-r=huud0]");
  const $e1 = $root.querySelector("[data-r=huud1]");
  const $flush = () => {
    if ($busy) return;
    $busy = 1;
    try {
      do {
        const $mask = $dirty;
        $dirty = 0;
        if ($mask & 1) {
          ($e1.childNodes[1] || $e1.querySelector("br") ? $e1 : $e1.lastChild || $e1).textContent = status;
        }
        if ($live && $mask & 3) {
          report(`effect ${status}`);
        }
      } while ($dirty);
    } finally {
      $busy = 0;
    }
  };
  const $fire = ($el, $type, $handler) =>
    $handler.call($el, Object.defineProperties(new Event($type), { target: { value: $el }, currentTarget: { value: $el } }));
  const $f0 = (e) => {
    report(`${e.type} ${e.target === e.currentTarget} ${e.currentTarget.title}`); (Object.is(status, status = "loaded") || ($dirty |= 1));
    $flush();
  };
  $e0.addEventListener("load", $f0);
  if ($e0.complete && $e0.naturalWidth > 0) $fire($e0, "load", $f0);
  const $f1 = ($ev) => {
    failed($ev);
    $flush();
  };
  $e0.addEventListener("error", $f1);
  if ($e0.complete && $e0.naturalWidth === 0) $fire($e0, "error", $f1);
  $dirty = $live = 2;
  $flush();
}

export function $Thumbs($root) {
  let ready = 0;
  const $e0 = $root.querySelectorAll("[data-r=fuwg0]");
  const $e1 = $root.querySelector("[data-r=fuwg1]");
  const $flush = () => {
    ($e1.childNodes[1] ? $e1 : $e1.lastChild || $e1).textContent = ready;
  };
  $e0.forEach(($el) => {
    const $f0 = () => {
      const i = +$el.dataset.i;
      const name = $el.dataset.v;
      report(`${name} ${i}`); ready += 1;
      $flush();
    };
    $el.addEventListener("load", $f0);
    if ($el.complete && $el.naturalWidth > 0) $f0();
  });
}

export function $Clip($root) {
  let length = 0;
  const playable = () => report("playable");
  const $e0 = $root.querySelector("[data-r=htuo0]");
  const $e1 = $root.querySelector("[data-r=htuo1]");
  const $flush = () => {
    ($e1.childNodes[1] ? $e1 : $e1.lastChild || $e1).textContent = length;
  };
  const $fire = ($el, $type, $handler) =>
    $handler.call($el, Object.defineProperties(new Event($type), { target: { value: $el }, currentTarget: { value: $el } }));
  const $f0 = (e) => {
    (length = e.currentTarget.readyState);
    $flush();
  };
  $e0.addEventListener("loadedmetadata", $f0);
  if ($e0.readyState >= 1) $fire($e0, "loadedmetadata", $f0);
  const $f1 = function () { report(this.tagName); };
  $e0.addEventListener("loadeddata", $f1);
  if ($e0.readyState >= 2) $f1.call($e0);
  $e0.addEventListener("canplay", playable);
  if ($e0.readyState >= 3) $fire($e0, "canplay", playable);
}

export function $Zoom($root) {
  let scale = 1;
  const $e0 = $root.querySelector("[data-r=cdcj0]");
  const $flush = () => {
    ($e0.childNodes[1] ? $e0 : $e0.lastChild || $e0).textContent = scale;
  };
  $e0.addEventListener("wheel", (e) => {
    (scale += e.deltaY);
    $flush();
  }, { passive: true });
  $root.addEventListener("touchstart", ($ev) => {
    const $hit = $ev.target;
    if ($hit.closest("[data-r=cdcj1]")) {
      (scale = 1);
      $flush();
    } else if ($hit.closest("[data-r=cdcj2]")) {
      (scale = 2);
      $flush();
    }
  }, { passive: true });
}

export function $Pads($root) {
  let last = "none";
  function hold(e: TouchEvent) {
    e.preventDefault();
    last = "hold";
  }
  const $one = ($n) => $root.querySelector("[data-r=uyes" + $n + "]");
  const $e2 = $one(2);
  const $e3 = $one(3);
  const $e4 = $one(4);
  const $e5 = $one(5);
  const $flush = () => {
    ($e5.childNodes[1] || $e5.querySelector("br") ? $e5 : $e5.lastChild || $e5).textContent = last;
  };
  $root.addEventListener("wheel", ($ev) => {
    const $hit = $ev.target;
    if ($hit.closest("[data-r=uyes0]")) {
      const e = $ev;
      e.preventDefault(); last = "held";
      $flush();
    } else if ($hit.closest("[data-r=uyes1]")) {
      (last = "free");
      $flush();
    }
  }, { passive: false });
  $e2.addEventListener("touchstart", ($ev) => {
    hold($ev);
    $flush();
  }, { passive: false });
  $e3.addEventListener("touchmove", () => {
    (last = "move");
    $flush();
  }, { capture: true, passive: true });
  $e4.addEventListener("scroll", () => {
    (last = "scroll");
    $flush();
  }, { passive: true });
}
