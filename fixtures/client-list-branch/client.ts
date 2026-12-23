import { reconcile as $reconcile } from "stato:helper/reconcile";
export function $Tasks($root) {
  const [$p0, label] = JSON.parse($root.dataset.p ?? $root.querySelector("[data-d]").textContent);
  let all = $p0;
  let picked = "a";
  const $t0 = $root.querySelector("[data-t=lpjy0]");
  const $k0 = (t, i) => t.id;
  const $fill0 = ($row, t, i) => {
    $row.querySelector("[data-r=lpjy1]").textContent = t.name;
    const $t2 = $row.querySelector("[data-t=lpjy2]");
    const $e2 = $t2.content.firstChild || $t2.previousSibling;
    const $on2 = !!(t.note);
    if ($on2 === !!$t2.content.firstChild) $on2 ? $t2.before($e2) : $t2.content.append($e2);
    if ($on2) {
      $e2.setAttribute("title", t.note);
      const $t3 = $e2.querySelector("[data-t=lpjy3]");
      const $e3 = $t3.content.firstChild || $t3.previousSibling;
      const $on3 = !!(picked === t.id);
      if ($on3 === !!$t3.content.firstChild) $on3 ? $t3.before($e3) : $t3.content.append($e3);
      if ($on3) {
        $e3.textContent = i + 1;
      }
      $e2.querySelector("[data-r=lpjy4]").textContent = label;
    }
    const $t5 = $row.querySelector("[data-t=lpjy5]");
    const $e5 = $t5.content.firstChild || $t5.previousSibling;
    const $t6 = $row.querySelector("[data-t=lpjy6]");
    const $e6 = $t6.content.firstChild || $t6.previousSibling;
    const $n5 = (t.done) ? 0 : 1;
    if ($n5 !== 0 && !$t5.content.firstChild) $t5.content.append($e5);
    if ($n5 !== 1 && !$t6.content.firstChild) $t6.content.append($e6);
    if ($n5 === 0 && $t5.content.firstChild) $t5.before($e5);
    if ($n5 === 1) {
      if ($t6.content.firstChild) $t6.before($e6);
      $e6.querySelector("[data-r=lpjy7]").textContent = t.name;
    }
    const $t8 = $row.querySelector("[data-t=lpjy8]");
    const $e8 = $t8.content.firstChild || $t8.previousSibling;
    const $on8 = !!(picked === "");
    if ($on8 === !!$t8.content.firstChild) $on8 ? $t8.before($e8) : $t8.content.append($e8);
  };
  const $at0 = ($el) => {
    const $key = $el.closest("[data-k]").dataset.k;
    const $items = all;
    const $i = $items.findIndex(($x, $n) => String($k0($x, $n)) === $key);
    return $i < 0 ? undefined : [$items[$i], $i];
  };
  const $flush = () => {
    $reconcile($t0, all, $k0, $fill0);
  };
  $root.addEventListener("click", ($ev) => {
    let $hit;
    if (($hit = $ev.target.closest("[data-r=lpjy6]"))) {
      const $it = $at0($hit);
      if ($it) {
        let [t] = $it;
        (picked = t.id);
        $flush();
      }
    } else if (($hit = $ev.target.closest("[data-r=lpjy9]"))) {
      const $it = $at0($hit);
      if ($it) {
        let [t] = $it;
        (all = all.map((other) => (other.id === t.id ? { ...other, done: !other.done } : other)));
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
  const $fill4 = ($row, t) => {
    $row.textContent = t.name;
  };
  const $k7 = (t) => t.id;
  const $fill7 = ($row, t) => {
    $row.textContent = t.name;
  };
  const $k10 = (t) => t.id;
  const $fill10 = ($row, t) => {
    const $t11 = $row.querySelector("[data-t=amau11]");
    const $e11 = $t11.content.firstChild || $t11.previousSibling;
    const $on11 = !!(t.done);
    if ($on11 === !!$t11.content.firstChild) $on11 ? $t11.before($e11) : $t11.content.append($e11);
    if ($on11) {
      $e11.textContent = t.name;
    }
  };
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
      if ($m3 & 1) $reconcile($t4, all, $k4, $fill4);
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
      if ($m6 & 1) $reconcile($t7, all, $k7, $fill7);
    }
    if ($i6 === 1) {
      if ($m6 & 1) $reconcile($t10, all, $k10, $fill10);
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
