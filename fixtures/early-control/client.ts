import { reconcile as $reconcile } from "stato:helper/reconcile";
import { push as $push, receive as $receive } from "stato:helper/props";
import { meet as $plain } from "stato:helper/early";
import { judge as $judge } from "stato:helper/early-hard";
import { meetRows as $meetRows } from "stato:helper/early-rows";
const $meet = ($meetings, $later) => $plain($meetings, $later, $judge);
import { ready as $ready, wake as $wake } from "stato:helper/wake";
import { consume as $consume, provide as $provide } from "stato:helper/context";
import { store as $store } from "stato:helper/store";
export function $Box($root) {
  const [$p0] = JSON.parse($root.dataset.p);
  let checked = $p0;
  let $dirty = 0;
  const $flush = () => {
    const $mask = $dirty;
    $dirty = 0;
    if ($mask & 1) {
      checked == null || ($root.checked = checked);
    }
  };
  const $h0 = ($ev) => {
    $root.$given?.onChange?.($ev);
  };
  let $meet, $on;
  $receive($root, ([$n0]) => {
    Object.is(checked, checked = $n0) || ($dirty |= 1);
    $on || ($dirty &= -2);
    $flush();
  });
  const $sync = () => {
    if ($meet = $ready($root, $sync)) {
      $on = 1;
      $meet(() => [
        [$root, checked, ["change", $h0]],
      ]);
      $dirty |= 1;
    }
    $flush();
  };
  $sync();
  addEventListener("pageshow", $sync);
  $root.addEventListener("change", $h0);
}

export function $Unheard($root) {
  const [$p0] = JSON.parse($root.dataset.p);
  let value = $p0;
  const $flush = () => {
    value == null || ($root.value = value);
  };
  $receive($root, ([$n0]) => {
    value = $n0;
    $flush();
  });
  const $sync = () => {
    $flush();
  };
  $sync();
  addEventListener("pageshow", $sync);
}

export function $Group($root) {
  let value = "a";
  const $y0 = new Set();
  $provide($root, {
    pcnupa: $store({
      get value() { return value; },
      set value($v) { value = $v; },
    }, $y0),
  });
}

export function $Item($root) {
  const [value] = JSON.parse($root.dataset.p);
  const group = $consume($root, "pcnupa");
  const [$x0, $y0] = group.$;
  let $z0 = $root;
  let $dirty = 0;
  let $out = 0;
  const $pull = () => {
    Object.is($z0, $z0 = group.value) || ($dirty |= 1);
    return $dirty;
  };
  const $flush = () => {
    Object.is($z0, $z0 = group.value) || ($dirty |= 1);
    const $mask = $dirty;
    $dirty = 0;
    if ($mask & 1) {
      $root.checked = group.value === value;
    }
    if ($out & 1) {
      $out &= -2;
      $y0.forEach(($f) => $f !== $flush && $f());
    }
  };
  const $h0 = ($ev) => {
    (($out |= 1, $x0.value = value));
    $flush();
  };
  $y0.add($flush);
  const $sync = () => {
    $pull();
    if ($meet(() => [
      [$root, group.value === value, ["change", $h0]],
    ], () => $flush($dirty |= 1))) $dirty &= -2;
    else $dirty |= 1;
    $flush();
  };
  $sync();
  addEventListener("pageshow", $sync);
  $root.addEventListener("change", $h0);
}

export function $Rows($root) {
  let list = [{ id: 1, on: false }, { id: 2, on: true }];
  let $dirty = 0;
  let $busy, $old;
  const flip = (id: number) => (($old = list = list.map((row) => (row.id === id ? { ...row, on: !row.on } : row)), $dirty |= 1, $old));
  const $t0 = $root.querySelector("[data-t=rkjr0]");
  const $k0 = (row) => row.id;
  const $fill0 = ($row, $key) => {
    $row.setAttribute("data-k", $key);
    const $e1 = $row.querySelector("[data-r=rkjr1]");
    let $b0;
    if ($row.isConnected) {
      const $h0 = ($ev) => {
        const $it = $at0($ev.currentTarget);
        if ($it) {
          let [row] = $it;
          flip(row.id);
          $flush();
        }
      };
      $e1.$bound = () => [$e1, $b0, ["change", $h0]];
    }
    return (row) => {
      $b0 = row.on;
      if (!$e1.$held) $e1.checked = $b0;
    };
  };
  const $list0 = $reconcile($t0, () => list, $k0, $fill0);
  const $at0 = ($el) => {
    const $key = $el.closest("[data-k]").dataset.k;
    let $it;
    list.some(($x, $n) => `${$k0($x, $n)}` === $key && ($it = [$x, $n]));
    return $it;
  };
  const $flush = () => {
    if ($busy) return;
    $busy = 1;
    try {
      do {
        const $mask = $dirty;
        $dirty = 0;
        if ($mask & 1) $list0();
      } while ($dirty);
    } finally {
      $busy = 0;
    }
  };
  const $sync = () => {
    $meetRows($meet, $root, () => $flush($dirty |= 1));
    if ($dirty) $flush();
  };
  $sync();
  addEventListener("pageshow", $sync);
  $root.addEventListener("change", ($ev) => {
    const $hit = $ev.target.closest("[data-r=rkjr1]");
    if ($hit) {
      const $it = $at0($hit);
      if ($it) {
        let [row] = $it;
        flip(row.id);
        $flush();
      }
    }
  });
}

export function $Form($root) {
  let on = false;
  let text = "";
  let $dirty = 0;
  const $e0 = $root.querySelector("[data-o=tegc0]");
  const $e1 = $root.querySelector("[data-o=tegc1]");
  const $e2 = $root.querySelector("[data-r=tegc2]");
  const $flush = ($v) => {
    const $mask = $dirty;
    $dirty = 0;
    if ($mask & 1) {
      $push($e0, [on]);
    }
    if ($mask & 2) {
      $push($e1, [text]);
    }
    return $v;
  };
  $e0.$given = {
    onChange: () => $flush((($dirty |= 1, on = !on))),
  };
  $wake($e0, $meet);
  $e2.addEventListener("click", () => {
    (($dirty |= 2, text = "set"));
    $flush();
  });
}
