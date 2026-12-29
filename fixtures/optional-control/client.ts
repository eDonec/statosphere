import { push as $push, receive as $receive } from "stato:helper/props";
import { meet as $meet } from "stato:helper/early";
import { ready as $ready, wake as $wake } from "stato:helper/wake";
export function $Field($root) {
  const [$p0] = JSON.parse($root.dataset.p);
  let $l_disabled = $root;
  let value = $p0;
  let $dirty = 0;
  const $flush = () => {
    const $mask = $dirty;
    $dirty = 0;
    if ($mask & 1) {
      $root.toggleAttribute("disabled", !!($l_disabled));
    }
    if ($mask & 2) {
      value == null || ($root.value = value);
    }
  };
  const $h0 = ($ev) => {
    $root.$given?.onInput?.($ev);
  };
  let $meet, $on;
  $receive($root, ([$n0, $n1]) => {
    Object.is($l_disabled, $l_disabled = $n0) || ($dirty |= 1);
    Object.is(value, value = $n1) || ($dirty |= 2);
    $on || ($dirty &= -3);
    $flush();
  });
  const $sync = () => {
    if ($meet = $ready($root, $sync)) {
      $on = 1;
      $meet(() => [
        [$root, value, ["input", $h0]],
      ]);
      $dirty |= 2;
    }
    $flush();
  };
  $sync();
  addEventListener("pageshow", $sync);
  $root.addEventListener("input", $h0);
}

export function $Notes($root) {
  const [$p0] = JSON.parse($root.dataset.p);
  let $l_disabled = $root;
  let $l_value = $p0;
  let $dirty = 0;
  const $flush = () => {
    const $mask = $dirty;
    $dirty = 0;
    if ($mask & 1) {
      $root.toggleAttribute("disabled", !!($l_disabled));
    }
    if ($mask & 2) {
      $l_value == null || Object.is(+$root.value, $l_value) || ($root.value = $l_value);
    }
  };
  $receive($root, ([$n0, $n1]) => {
    Object.is($l_disabled, $l_disabled = $n0) || ($dirty |= 1);
    Object.is($l_value, $l_value = $n1) || ($dirty |= 2);
    $flush();
  });
  const $sync = () => {
    $dirty |= 2;
    $flush();
  };
  $sync();
  addEventListener("pageshow", $sync);
}

export function $Choice($root) {
  const [$p0] = JSON.parse($root.dataset.p ?? [...$root.querySelectorAll("[data-d]")].at(-1).textContent);
  let $l_disabled = $root;
  let $l_value = $p0;
  let $dirty = 0;
  const $own = ($el) => $el.closest("[data-c=pcnu]") === $root;
  const $e0 = [...$root.querySelectorAll("[data-r=pcnu0]")].find($own);
  const $flush = () => {
    const $mask = $dirty;
    $dirty = 0;
    if ($mask & 1) {
      $e0.toggleAttribute("disabled", !!($l_disabled));
    }
    if ($mask & 2) {
      $l_value == null || Object.is(+$e0.value, $l_value) || ($e0.value = $l_value);
    }
  };
  $receive($root, ([$n0, $n1]) => {
    Object.is($l_disabled, $l_disabled = $n0) || ($dirty |= 1);
    Object.is($l_value, $l_value = $n1) || ($dirty |= 2);
    $flush();
  });
  const $sync = () => {
    $dirty |= 2;
    $flush();
  };
  $sync();
  addEventListener("pageshow", $sync);
}

export function $Limit($root) {
  const [$p0, $p1] = JSON.parse($root.dataset.p);
  let disabled = $root;
  let on = $p1;
  let value = $p0;
  let $dirty = 0;
  const $e0 = $root.querySelector("[data-r=aaqe0]");
  const $e1 = $root.querySelector("[data-r=aaqe1]");
  const $flush = () => {
    const $mask = $dirty;
    $dirty = 0;
    if ($mask & 1) {
      $e0.toggleAttribute("disabled", !!(disabled));
    }
    if ($mask & 2) {
      on == null || ($e0.checked = on);
    }
    if ($mask & 1) {
      $e1.toggleAttribute("disabled", !!(disabled));
    }
    if ($mask & 4) {
      value == null || Object.is(+$e1.value, value) || ($e1.value = value);
    }
  };
  $receive($root, ([$n0, $n1, $n2]) => {
    Object.is(disabled, disabled = $n0) || ($dirty |= 1);
    Object.is(on, on = $n1) || ($dirty |= 2);
    Object.is(value, value = $n2) || ($dirty |= 4);
    $flush();
  });
  const $sync = () => {
    $dirty |= 6;
    $flush();
  };
  $sync();
  addEventListener("pageshow", $sync);
}

export function $Form($root) {
  let text = "";
  let level = 1;
  let busy = false;
  let $dirty = 0;
  const $e0 = $root.querySelector("[data-o=ynor0]");
  const $e1 = $root.querySelector("[data-o=ynor1]");
  const $e2 = $root.querySelector("[data-o=ynor2]");
  const $e3 = $root.querySelector("[data-o=ynor3]");
  const $e4 = $root.querySelector("[data-o=ynor4]");
  const $e5 = $root.querySelector("[data-o=ynor5]");
  const $e6 = $root.querySelector("[data-o=ynor6]");
  const $e7 = $root.querySelector("[data-o=ynor7]");
  const $e8 = $root.querySelector("[data-r=ynor8]");
  const $flush = ($v) => {
    const $mask = $dirty;
    $dirty = 0;
    if ($mask & 1) {
      $push($e0, [void 0, text]);
    }
    if ($mask & 4) {
      $push($e1, [busy]);
    }
    if ($mask & 1) {
      $push($e2, [void 0, text]);
    }
    if ($mask & 4) {
      $push($e3, [busy]);
    }
    if ($mask & 1) {
      $push($e4, [void 0, text]);
    }
    if ($mask & 4) {
      $push($e5, [busy]);
    }
    if ($mask & 2) {
      $push($e6, [void 0, level > 1, level]);
    }
    if ($mask & 4) {
      $push($e7, [busy]);
    }
    return $v;
  };
  $e0.$given = {
    onInput: (event) => $flush((($dirty |= 1, text = event.currentTarget.value))),
  };
  $wake($e0, $meet);
  $e8.addEventListener("click", () => {
    try {
      ($dirty |= 4, busy = !busy); ($dirty |= 2, level++);
    } finally {
      $flush();
    }
  });
}
