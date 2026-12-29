import { reconcile as $reconcile, text as $text } from "stato:helper/reconcile";
export function $Tasks($root) {
  const [$p0, label] = JSON.parse($root.dataset.p ?? $root.querySelector("[data-d]").textContent);
  let all = $p0;
  let picked = "a";
  let $dirty = 0;
  const $t0 = $root.querySelector("[data-t=lpjy0]");
  const $k0 = (t) => t.id;
  const $fill0 = ($row, $key) => {
    $row.setAttribute("data-k", $key);
    const $e1 = $row.querySelector("[data-r=lpjy1]");
    const $t2 = $row.querySelector("[data-t=lpjy2]");
    const $e2 = $t2.content.firstChild || $t2.previousSibling;
    const $t3 = $e2.querySelector("[data-t=lpjy3]");
    const $e3 = $t3.content.firstChild || $t3.previousSibling;
    const $t4 = $row.querySelector("[data-t=lpjy4]");
    const $e4 = $t4.content.firstChild || $t4.previousSibling;
    const $t5 = $row.querySelector("[data-t=lpjy5]");
    const $e5 = $t5.content.firstChild || $t5.previousSibling;
    const $e6 = $e5.querySelector("[data-r=lpjy6]");
    const $t7 = $row.querySelector("[data-t=lpjy7]");
    const $e7 = $t7.content.firstChild || $t7.previousSibling;
    let $on2 = !$t2.content.firstChild;
    let $on3 = !$t3.content.firstChild;
    const $s4 = [[$e4, $t4], [$e5, $t5]];
    let $i4 = $s4.findIndex(([, $t]) => !$t.content.firstChild);
    let $on7 = !$t7.content.firstChild;
    let $v0 = $row, $v1 = $row, $v2 = $row, $v3 = $row, $v4 = $row;
    return (t, i, $now) => {
      if ($now < 0) {
        if ($v0 !== ($v0 = t.name)) $text($e1, $v0);
      }
      if ($now < 0) {
        if (!!(t.note) !== $on2) ($on2 = !$on2) ? $t2.before($e2) : $t2.content.append($e2);
      }
      if ($on2) {
        if ($now < 0) {
          if ($v1 !== ($v1 = t.note)) $e2.setAttribute("title", $v1);
        }
        if ($now & 2) {
          if (!!(picked === t.id) !== $on3) ($now = -1, $on3 = !$on3) ? $t3.before($e3) : $t3.content.append($e3);
        }
        if ($on3) {
          if ($now < 0) {
            if ($v2 !== ($v2 = i + 1)) $text($e3, $v2);
          }
        }
        if ($now < 0) {
          if ($v3 !== ($v3 = label)) (/#|FONT/.test($e2.lastChild?.nodeName) || $e2.append(""), $e2.lastChild).textContent = $v3;
        }
      }
      if ($now < 0) {
        const $n4 = (t.done) ? 0 : 1;
        if ($n4 !== $i4) {
          $s4[$i4]?.[1].content.append($s4[$i4][0]);
          $s4[$i4 = $n4]?.[1].before($s4[$i4][0]);
        }
      }
      if ($i4 === 1) {
        if ($now < 0) {
          if ($v4 !== ($v4 = t.name)) $text($e6, $v4);
        }
      }
      if ($now & 2) {
        if (!!(picked === "") !== $on7) ($now = -1, $on7 = !$on7) ? $t7.before($e7) : $t7.content.append($e7);
      }
    };
  };
  const $list0 = $reconcile($t0, () => all, $k0, $fill0);
  const $at0 = ($el) => {
    const $key = $el.closest("[data-k]").dataset.k;
    let $it;
    all.some(($x, $n) => `${$k0($x, $n)}` === $key && ($it = [$x, $n]));
    return $it;
  };
  const $flush = () => {
    const $mask = $dirty;
    $dirty = 0;
    if ($mask & 3) $list0($mask & 1 ? -1 : $mask, $mask & 1);
  };
  $root.addEventListener("click", ($ev) => {
    let $hit;
    if (($hit = $ev.target.closest("[data-r=lpjy5]"))) {
      const $it = $at0($hit);
      if ($it) {
        let [t] = $it;
        (($dirty |= 2, picked = t.id));
        $flush();
      }
    } else if (($hit = $ev.target.closest("[data-r=lpjy8]"))) {
      const $it = $at0($hit);
      if ($it) {
        let [t] = $it;
        ((all = all.map((other) => (other.id === t.id ? { ...other, done: !other.done } : other)), $dirty |= 1));
        $flush();
      }
    }
  });
}

export function $Views($root) {
  const [$p0] = JSON.parse($root.dataset.p ?? $root.querySelector("[data-d]").textContent);
  let all = $p0;
  let open = false;
  let wide = true;
  let $dirty = 0;
  const $t3 = $root.querySelector("[data-t=amau3]");
  const $e3 = $t3.content.firstElementChild;
  let $on3 = false;
  const $t4 = $e3.querySelector("[data-t=amau4]");
  const $e6 = $root.querySelector("[data-r=amau6]");
  const $t6 = document.createElement("template");
  const $t9 = $root.querySelector("[data-t=amau9]");
  const $e9 = $t9.content.firstElementChild;
  const $s6 = [[$e6, $t6], [$e9, $t9]];
  let $i6 = 0;
  const $t7 = $e6.querySelector("[data-t=amau7]");
  const $t10 = $e9.querySelector("[data-t=amau10]");
  const $k4 = (t) => t.id;
  const $fill4 = ($row) => {
    let $v0 = $row;
    return (t) => {
      if ($v0 !== ($v0 = t.name)) $text($row, $v0);
    };
  };
  const $list4 = $reconcile($t4, () => all, $k4, $fill4);
  const $k7 = (t) => t.id;
  const $fill7 = ($row) => {
    let $v0 = $row;
    return (t) => {
      if ($v0 !== ($v0 = t.name)) $text($row, $v0);
    };
  };
  const $list7 = $reconcile($t7, () => all, $k7, $fill7);
  const $k10 = (t) => t.id;
  const $fill10 = ($row) => {
    const $t11 = $row.querySelector("[data-t=amau11]");
    const $e11 = $t11.content.firstChild || $t11.previousSibling;
    let $on11 = !$t11.content.firstChild;
    let $v0 = $row;
    return (t) => {
      if (!!(t.done) !== $on11) ($on11 = !$on11) ? $t11.before($e11) : $t11.content.append($e11);
      if ($on11) {
        if ($v0 !== ($v0 = t.name)) $text($e11, $v0);
      }
    };
  };
  const $list10 = $reconcile($t10, () => all, $k10, $fill10);
  const $flush = () => {
    const $mask = $dirty;
    $dirty = 0;
    let $m3 = $mask;
    if ($mask & 2) {
      if (!!(open) !== $on3) {
        $m3 = -1;
        ($on3 = !$on3) ? $t3.replaceWith($e3) : $e3.replaceWith($t3);
      }
    }
    if ($on3) {
      if ($m3 & 1) $list4(0);
    }
    let $m6 = $mask;
    if ($mask & 4) {
      const $n6 = (wide) ? 0 : 1;
      if ($n6 !== $i6) {
        $m6 = -1;
        $s6[$i6]?.[0].replaceWith($s6[$i6][1]);
        $i6 = $n6;
        $s6[$i6]?.[1].replaceWith($s6[$i6][0]);
      }
    }
    if ($i6 === 0) {
      if ($m6 & 1) $list7(0);
    }
    if ($i6 === 1) {
      if ($m6 & 1) $list10(0);
    }
  };
  $root.addEventListener("click", ($ev) => {
    const $in = ($n) => $ev.target.closest("[data-r=amau" + $n + "]");
    if ($in(0)) {
      (($dirty |= 2, open = !open));
      $flush();
    } else if ($in(1)) {
      (($dirty |= 4, wide = !wide));
      $flush();
    } else if ($in(2)) {
      ((all = all.slice(1), $dirty |= 1));
      $flush();
    }
  });
}
