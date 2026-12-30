import { reconcile as $reconcile } from "stato:helper/reconcile";
import { $Clock as $$Clock } from "stato:part/input.tsx#Clock";
import { $Stock as $$Stock } from "stato:part/input.tsx#Stock";
import { $Sized as $$Sized } from "stato:part/input.tsx#Sized";
import { $Hello as $$Hello } from "stato:part/input.tsx#Hello";
import { $Line as $$Line } from "stato:part/input.tsx#Line";
import { consume as $consume, provide as $provide } from "stato:helper/context";
import { store as $store } from "stato:helper/store";
import { cart } from "./shop.ts";

export function $Clock($root) {
  const [every] = JSON.parse($root.dataset.p);
  let ticks = 0;
  const $flush = () => {
    ($root.childNodes[1] ? $root : $root.lastChild || $root).textContent = ticks;
  };
  {
    const timer = setInterval(() => $flush((ticks = Date.now())), every);
  }
}

export function $Stock($root) {
  const [$p0] = JSON.parse($root.dataset.p);
  let $rv_stock = 0;
  let $rl_stock = false;
  let $dirty = 0;
  let $rc_stock;
  const $rf_stock = async () => {
    $rc_stock?.abort();
    const $c = ($rc_stock = new AbortController());
    ($dirty |= 2, $rl_stock = true);
    try {
      const $x = await (({ signal }) => fetch(`/stock/${$p0}`, { signal }).then((r) => r.json() as Promise<number>))({ signal: $c.signal });
      if ($c === $rc_stock) ($dirty |= 1, $rv_stock = $x);
    } catch {
      await 0;
    }
    if ($c === $rc_stock) {
      $rc_stock = undefined;
      ($dirty |= 2, $rl_stock = false);
      $flush();
    }
  };
  const $flush = () => {
    const $mask = $dirty;
    $dirty = 0;
    if ($mask & 2) {
      $root.ariaBusy = $rl_stock;
    }
    if ($mask & 1) {
      ($root.childNodes[1] ? $root : $root.lastChild || $root).textContent = $rv_stock;
    }
  };
  $rf_stock();
  $flush();
}

export function $Line($root) {
  const [id] = JSON.parse($root.dataset.p ?? $root.querySelector("[data-d]").textContent);
  const [$x0, $y0] = cart.$;
  let $out = 0;
  const $e0 = $root.querySelector("[data-r=zgqo0]");
  const $e1 = $root.querySelector("[data-r=zgqo1]");
  const $flush = () => {
    ($e0.childNodes[1] || $e0.querySelector("br") ? $e0 : $e0.lastChild || $e0).textContent = (cart.lines.find((entry) => entry.id === id)!).name;
    if ($out & 1) {
      $out &= -2;
      $y0.forEach(($f) => $f !== $flush && $f());
    }
  };
  $y0.add($flush);
  $flush();
  $e1.addEventListener("click", () => {
    (($x0.lines = cart.lines.filter((entry) => entry.id !== id), $out |= 1));
    $flush();
  });
}

export function $Sized($root) {
  const [name] = JSON.parse($root.dataset.p);
  const config = $consume($root, "xbryux");
  const [$x0, $y0] = config.$;
  let $out = 0;
  const $flush = () => {
    ($root.childNodes[1] || $root.querySelector("br") ? $root : $root.lastChild || $root).textContent = `${name} ${config.size}`;
    if ($out & 1) {
      $out &= -2;
      $y0.forEach(($f) => $f !== $flush && $f());
    }
  };
  $y0.add($flush);
  $flush();
  $root.addEventListener("click", () => {
    (($out |= 1, $x0.size = name));
    $flush();
  });
}

export function $Hello($root) {
  {
    document.title = "Hello";
  }
}

export function $Rows($root) {
  let ids = ["a"];
  let $dirty = 0;
  let $busy;
  const $own = ($el) => $el.closest("[data-c=rkjr]") === $root;
  const $e0 = [...$root.querySelectorAll("[data-r=rkjr0]")].find($own);
  const $t1 = [...$root.querySelectorAll("[data-t=rkjr1]")].find($own);
  const $safe = ($r, $on) => {
    try {
      return $r[1]($on);
    } catch ($x) {
      reportError($x);
      return $on || $safe($r);
    }
  };
  const $k1 = (id) => id;
  let $kept1 = [];
  const $fill1 = ($row, $key) => {
    $row.setAttribute("data-k", $key);
    const $q = ($n) => $row.querySelector("[data-r=rkjr" + $n + "]");
    const $e2 = $q(2);
    const $e3 = $q(3);
    const $e4 = $q(4);
    const $e5 = $q(5);
    let $f2, $f3, $f4, $f5;
    return (id) => {
      const $a2 = { label: id };
      $f2 ? $f2($a2) : ($f2 = $$Clock($e2, $a2, $kept1, $row));
      const $a3 = { id: id };
      $f3 ? $f3($a3) : ($f3 = $$Stock($e3, $a3, $kept1, $row));
      const $a4 = { name: id };
      $f4 ? $f4($a4) : ($f4 = $$Sized($e4, $a4, $kept1, $row, $root));
      const $a5 = {  };
      $f5 ? $f5($a5) : ($f5 = $$Hello($e5, $a5, $kept1, $row));
    };
  };
  let $items1;
  const $list1 = $reconcile($t1, () => $items1, $k1, $fill1);
  const $flush = () => {
    if ($busy) return;
    $busy = 1;
    try {
      do {
        const $mask = $dirty;
        $dirty = 0;
        if ($mask & 1) {
          $items1 = ids;
          const $ids = new Set($items1.map(($x, $n) => `${$k1($x, $n)}`));
          $kept1 = $kept1.filter(($r) => $ids.has($r[0].dataset.k) || $safe($r));
          if (!($dirty & 1)) {
            $list1();
            $kept1 = $kept1.filter(($r) => $r[0].parentNode || $safe($r));
            $kept1.every(($r) => $safe($r, 1) && !($dirty & 1));
          }
        }
      } while ($dirty);
    } finally {
      $busy = 0;
    }
  };
  $dirty |= 1;
  $flush();
  $e0.addEventListener("click", () => {
    (($dirty |= 1, ids = []));
    $flush();
  });
}

export function $Lines($root) {
  const [, $y0] = cart.$;
  let $z0 = $root;
  let $dirty = 0;
  let $busy;
  const $t0 = $root.querySelector("[data-t=trre0]");
  const $safe = ($r, $on) => {
    try {
      return $r[1]($on);
    } catch ($x) {
      reportError($x);
      return $on || $safe($r);
    }
  };
  const $k0 = (line) => line.id;
  let $kept0 = [];
  const $fill0 = ($row, $key) => {
    $row.setAttribute("data-k", $key);
    const $e1 = $row.querySelector("[data-r=trre1]");
    let $f1;
    return (line) => {
      const $a1 = { id: line.id };
      $f1 ? $f1($a1) : ($f1 = $$Line($e1, $a1, $kept0, $row));
    };
  };
  let $items0;
  const $list0 = $reconcile($t0, () => $items0, $k0, $fill0);
  const $pull = () => {
    Object.is($z0, $z0 = cart.lines) || ($dirty |= 1);
    return $dirty;
  };
  const $flush = () => {
    if ($busy) return;
    $busy = 1;
    $pull();
    try {
      do {
        const $mask = $dirty;
        $dirty = 0;
        if ($mask & 1) {
          $items0 = cart.lines;
          const $ids = new Set($items0.map(($x, $n) => `${$k0($x, $n)}`));
          $kept0 = $kept0.filter(($r) => $ids.has($r[0].dataset.k) || $safe($r));
          if (!($pull() & 1)) {
            $list0();
            $kept0 = $kept0.filter(($r) => $r[0].parentNode || $safe($r));
            $kept0.every(($r) => $safe($r, 1) && !($pull() & 1));
          }
        }
      } while ($pull());
    } finally {
      $busy = 0;
    }
  };
  $y0.add($flush);
  $dirty |= 1;
  $flush();
}

export function $Shop($root) {
  let size = "m";
  const $y0 = new Set();
  $provide($root, {
    xbryux: $store({
      get size() { return size; },
      set size($v) { size = $v; },
    }, $y0),
  });
}
