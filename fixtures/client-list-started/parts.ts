import { text as $text } from "stato:helper/reconcile";
export const $Clock = ($root, $props, $kept, $row) => {
  let $dirty = 0;
  let $busy, $live, $u0;
  let every, label;
  const $take = ({ "every": $n0 = 1000, "label": $n1 }) => {
    Object.is(every, every = $n0) || ($dirty |= 1);
    Object.is(label, label = $n1) || ($dirty |= 2);
  };
  $take($props);
  let ticks = 0;
  let $v0 = $root, $v1 = $root;
  const $stop = () => {
    $busy = 2;
    $live = 0;
    $u0?.($u0 = undefined);
  };
  const $flush = () => {
    if ($busy) return;
    $busy = 1;
    try {
      do {
        const $mask = $dirty;
        $dirty = 0;
        if ($v0 !== ($v0 = label)) $root.setAttribute("title", $v0);
        if ($v1 !== ($v1 = ticks)) $text($root, $v1);
        if ($live && $mask & 9) {
          $u0?.($u0 = undefined);
          const timer = setInterval(() => $flush(((ticks = Date.now(), $dirty |= 4))), every);
          $u0 = () => clearInterval(timer);
        }
      } while ($busy < 2 && $dirty);
    } finally {
      if (--$busy) $stop();
    }
  };
  $flush();
  const $next = $take;
  $kept.push([$row, ($on) => {
    if (!$on) return $stop();
    if ($root.isConnected) {
      if (!$live) $dirty = $live = 8;
      $flush();
    }
    return 1;
  }]);
  return $next;
};

import { text as $text } from "stato:helper/reconcile";
export const $Stock = ($root, $props, $kept, $row) => {
  let $dirty = 0;
  let $busy, $live;
  let $l_id;
  const $take = ({ "id": $n0 }) => {
    Object.is($l_id, $l_id = $n0) || ($dirty |= 1);
  };
  $take($props);
  let $rv_stock = 0;
  let $rl_stock = false;
  let $rc_stock;
  const $rf_stock = async () => {
    if ($busy > 1) return;
    $rc_stock?.abort();
    const $c = ($rc_stock = new AbortController());
    ($dirty |= 4, $rl_stock = true);
    try {
      const $x = await (({ signal }) => fetch(`/stock/${$l_id}`, { signal }).then((r) => r.json() as Promise<number>))({ signal: $c.signal });
      if ($c === $rc_stock) ($dirty |= 2, $rv_stock = $x);
    } catch {
      await 0;
    }
    if ($c === $rc_stock) {
      $rc_stock = undefined;
      ($dirty |= 4, $rl_stock = false);
      $flush();
    }
  };
  let $v0 = $root, $v1 = $root;
  const $stop = () => {
    $busy = 2;
    $live = 0;
    $rc_stock = $rc_stock?.abort();
  };
  const $flush = () => {
    if ($busy) return;
    $busy = 1;
    try {
      do {
        const $mask = $dirty;
        $dirty = 0;
        if ($v0 !== ($v0 = $rl_stock)) $root.ariaBusy = $v0;
        if ($v1 !== ($v1 = $rv_stock)) $text($root, $v1);
        if ($live && $mask & 17) {
          $rf_stock();
        }
      } while ($busy < 2 && $dirty);
    } finally {
      if (--$busy) $stop();
    }
  };
  $flush();
  const $next = $take;
  $kept.push([$row, ($on) => {
    if (!$on) return $stop();
    if ($root.isConnected) {
      if (!$live) $dirty = $live = 16;
      $flush();
    }
    return 1;
  }]);
  return $next;
};

import { text as $text } from "stato:helper/reconcile";
import { consume as $consume } from "stato:helper/context";
export const $Sized = ($root, $props, $kept, $row, $at) => {
  const config = $consume($at, "xbryux");
  const [$x0, $y0] = config.$;
  let $busy, $out = 0;
  let name;
  const $take = ({ "name": $n0 }) => {
    name = $n0;
  };
  $take($props);
  let $v0 = $root;
  const $stop = () => {
    $busy = 2;
    $y0.delete($hear);
  };
  const $tell = () => {
    if ($out & 1) {
      $out &= -2;
      $y0.forEach(($f) => $f !== $hear && $f());
    }
  };
  const $flush = () => {
    $tell();
    if ($busy) return;
    if ($v0 !== ($v0 = `${name} ${config.size}`)) $text($root, $v0);
  };
  $flush();
  const $hear = () => queueMicrotask(() => $root.isConnected && $flush());
  $y0.add($hear);
  $root.addEventListener("click", () => {
    (($out |= 1, $x0.size = name));
    $flush();
  });
  const $next = ($props) => {
    $take($props);
    $flush();
  };
  $kept.push([$row, ($on) => $on || $stop()]);
  return $next;
};

export const $Hello = ($root, $props, $kept, $row) => {
  let $busy, $live, $u0;
  const $stop = () => {
    $busy = 2;
    $u0?.($u0 = undefined);
  };
  const $next = () => {};
  $kept.push([$row, ($on) => {
    if (!$on) return $stop();
    if ($root.isConnected) {
      if (!$live) {
        $live = 1;
        {
          document.title = "Hello";
          $u0 = () => (document.title = "");
        }
      }
    }
    return 1;
  }]);
  return $next;
};

import { text as $text } from "stato:helper/reconcile";
import { cart } from "./shop.ts";
export const $Line = ($root, $props, $kept, $row) => {
  const [$x0, $y0] = cart.$;
  let $busy, $out = 0;
  let id;
  const $take = ({ "id": $n0 }) => {
    id = $n0;
  };
  $take($props);
  const $e0 = $root.firstElementChild;
  const $e1 = $root.firstElementChild.nextElementSibling;
  let $v0 = $root;
  const $stop = () => {
    $busy = 2;
    $y0.delete($hear);
  };
  const $tell = () => {
    if ($out & 1) {
      $out &= -2;
      $y0.forEach(($f) => $f !== $hear && $f());
    }
  };
  const $flush = () => {
    $tell();
    if ($busy) return;
    if ($v0 !== ($v0 = (cart.lines.find((entry) => entry.id === id)!).name)) $text($e0, $v0);
  };
  $flush();
  const $hear = () => queueMicrotask(() => $root.isConnected && $flush());
  $y0.add($hear);
  $e1.addEventListener("click", () => {
    (($x0.lines = cart.lines.filter((entry) => entry.id !== id), $out |= 1));
    $flush();
  });
  const $next = ($props) => {
    $take($props);
    $flush();
  };
  $kept.push([$row, ($on) => $on || $stop()]);
  return $next;
};
