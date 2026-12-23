const $rows = new WeakMap();
export const $Clock = ($root, $props, $kept, $row) => {
  const $next = $rows.get($root);
  if ($next) return $next($props);
  let $dirty = 0;
  let $busy, $live, $u0;
  let every, label;
  const $take = ({ "every": $n0 = 1000, "label": $n1 }) => {
    Object.is(every, every = $n0) || ($dirty |= 1);
    Object.is(label, label = $n1) || ($dirty |= 2);
  };
  $take($props);
  let ticks = 0;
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
        $root.setAttribute("title", label);
        $root.textContent = ticks;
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
  $rows.set($root, ($props) => {
    $take($props);
    $flush();
  });
  $kept.push([$row, ($on) => {
    if (!$on) return $stop();
    if (!$live) {
      $dirty = $live = 8;
      $flush();
    }
    return 1;
  }]);
};

const $rows = new WeakMap();
export const $Stock = ($root, $props, $kept, $row) => {
  const $next = $rows.get($root);
  if ($next) return $next($props);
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
        $root.ariaBusy = $rl_stock;
        $root.textContent = $rv_stock;
        if ($live && $mask & 17) {
          $rf_stock();
        }
      } while ($busy < 2 && $dirty);
    } finally {
      if (--$busy) $stop();
    }
  };
  $flush();
  $rows.set($root, ($props) => {
    $take($props);
    $flush();
  });
  $kept.push([$row, ($on) => {
    if (!$on) return $stop();
    if (!$live) {
      $dirty = $live = 16;
      $flush();
    }
    return 1;
  }]);
};

import { consume as $consume } from "stato:helper/context";
const $rows = new WeakMap();
export const $Sized = ($root, $props, $kept, $row, $at) => {
  const $next = $rows.get($root);
  if ($next) return $next($props);
  const config = $consume($at, "xbryux");
  const [$x0, $y0] = config.$;
  let $busy, $out = 0;
  let name;
  const $take = ({ "name": $n0 }) => {
    name = $n0;
  };
  $take($props);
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
    $root.textContent = `${name} ${config.size}`;
  };
  $flush();
  $root.addEventListener("click", () => {
    (($out |= 1, $x0.size = name));
    $flush();
  });
  $rows.set($root, ($props) => {
    $take($props);
    $flush();
  });
  const $hear = () => $root.isConnected && $flush();
  $y0.add($hear);
  $kept.push([$row, ($on) => $on || $stop()]);
};

const $rows = new WeakMap();
export const $Hello = ($root, $props, $kept, $row) => {
  const $next = $rows.get($root);
  if ($next) return $next($props);
  let $busy, $live, $u0;
  const $stop = () => {
    $busy = 2;
    $u0?.($u0 = undefined);
  };
  const $flush = () => {
    if ($busy) return;
  };
  $flush();
  $rows.set($root, () => {
    $flush();
  });
  $kept.push([$row, ($on) => {
    if (!$on) return $stop();
    if (!$live) {
      $live = 1;
      {
        document.title = "Hello";
        $u0 = () => (document.title = "");
      }
    }
    return 1;
  }]);
};

import { cart } from "./shop.ts";
const $rows = new WeakMap();
export const $Line = ($root, $props, $kept, $row) => {
  const $next = $rows.get($root);
  if ($next) return $next($props);
  const [$x0, $y0] = cart.$;
  let $busy, $out = 0;
  let id;
  const $take = ({ "id": $n0 }) => {
    id = $n0;
  };
  $take($props);
  const $e0 = $root.children[0];
  const $e1 = $root.children[1];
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
    $e0.textContent = (cart.lines.find((entry) => entry.id === id)!).name;
  };
  $flush();
  $e1.addEventListener("click", () => {
    (($x0.lines = cart.lines.filter((entry) => entry.id !== id), $out |= 1));
    $flush();
  });
  $rows.set($root, ($props) => {
    $take($props);
    $flush();
  });
  const $hear = () => $root.isConnected && $flush();
  $y0.add($hear);
  $kept.push([$row, ($on) => $on || $stop()]);
};
