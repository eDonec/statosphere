export function $AmbientVideo($root) {
  let inView = false;
  let paused = false;
  let $dirty = 0;
  let $busy, $live;
  const $e0 = $root.querySelector("[data-r=oxms0]");
  const $e1 = $root.querySelector("[data-r=oxms1]");
  const $flush = () => {
    if ($busy) return;
    $busy = 1;
    try {
      do {
        const $mask = $dirty;
        $dirty = 0;
        if ($mask & 2) {
          $e1.ariaPressed = paused;
        }
        if ($live && $mask & 7) {
          if (inView && !paused) $e0.play();
    else $e0.pause();
        }
      } while ($dirty);
    } finally {
      $busy = 0;
    }
  };
  $e1.addEventListener("click", () => {
    ((Object.is(paused, paused = !paused) || ($dirty |= 2)));
    $flush();
  });
  {
    const io = new IntersectionObserver(([entry]) => $flush(((Object.is(inView, inView = entry.isIntersecting) || ($dirty |= 1)))));
    io.observe($e0);
  }
  $dirty = $live = 4;
  $flush();
}
