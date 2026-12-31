export function $Pair($root) {
  let a = 1;
  let b = 1;
  let $dirty = 0;
  const both = () => {
    ($dirty |= 1, a = 2);
    ($dirty |= 2, b = 2)
  };
  const $text = ($el, $value) => {
    ($el.childNodes[1] || $el.querySelector("br") ? $el : $el.lastChild || $el).textContent = $value;
  };
  const $one = ($n) => $root.querySelector("[data-r=oogn" + $n + "]");
  const $e0 = $one(0);
  const $e1 = $one(1);
  const $e2 = $one(2);
  const $flush = () => {
    const $mask = $dirty;
    $dirty = 0;
    if ($mask & 1) {
      $text($e1, a);
    }
    if ($mask & 2) {
      $text($e2, b);
    }
  };
  $e0.addEventListener("click", ($ev) => {
    both($ev);
    $flush();
  });
}

export function $Steps($root) {
  let count = 0;
  let last = 0;
  let runs = 0;
  let $dirty = 0;
  let $busy;
  const $d_twice = () => (count * 2);
  const go = async () => { try {
    if (count === 0) (Object.is(count, count = 1) || ($dirty |= 1))
    else (Object.is(count, ++count) || ($dirty |= 1));
    ($dirty |= 2, last = $d_twice());
    await $flush(Promise.resolve())
    ;($dirty |= 3, [count, last] = [last, count]);
    (Object.is(count, count += 10) || ($dirty |= 1));
    ($dirty |= 2, last--)
  } finally { $flush(); } };
  const $e0 = $root.querySelector("[data-r=whtw0]");
  const $e1 = $root.querySelector("[data-r=whtw1]");
  const $flush = ($v) => {
    if ($busy) return $v;
    $busy = 1;
    try {
      do {
        const $mask = $dirty;
        $dirty = 0;
        if ($mask & 7) {
          ($e1.childNodes[1] || $e1.querySelector("br") ? $e1 : $e1.lastChild || $e1).textContent = `${count} ${last} ${$d_twice()} ${runs}`;
        }
        if ($mask & 9) {
          $d_twice();
    ($dirty |= 4, runs = $d_twice())
        }
      } while ($dirty);
    } finally {
      $busy = 0;
    }
    return $v;
  };
  $e0.addEventListener("click", go);
  $dirty = 8;
  $flush();
}
