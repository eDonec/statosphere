import { reconcile as $reconcile } from "stato:helper/reconcile";
export function $Day($root) {
  let day = 1;
  let name = "";
  let $dirty = 0;
  const $one = ($n) => $root.querySelector("[data-r=wutg" + $n + "]");
  const $e0 = $one(0);
  const $e1 = $one(1);
  const $e2 = $one(2);
  const $e3 = $one(3);
  const $e4 = $one(4);
  const $e5 = $one(5);
  const $e6 = $one(6);
  const $e7 = $one(7);
  const $t8 = $root.querySelector("[data-t=wutg8]");
  const $e8 = $t8.content.firstElementChild;
  let $on8 = false;
  const $e9 = $one(9);
  const $e10 = $one(10);
  const $e11 = $one(11);
  const $e12 = $one(12);
  const $e13 = $one(13);
  const $e14 = $one(14);
  const $put = ($el, $node, $how) => (/#|FONT/.test($el[$node]?.nodeName) || $el[$how](""), $el[$node]);
  const $flush = () => {
    const $mask = $dirty;
    $dirty = 0;
    if ($mask & 1) {
      $e1.firstChild.textContent = day;
      $e2.firstChild.textContent = day;
    }
    if ($mask & 2) {
      $put($e3, "lastChild", "append").textContent = name;
      $put($e5, "nextSibling", "after").textContent = name;
    }
    if ($mask & 1) {
      $e4.lastChild.textContent = day;
    }
    if ($mask & 2) {
      $put($e6, "previousSibling", "before").textContent = name;
    }
    if ($mask & 1) {
      if (!!(day > 2) !== $on8) ($on8 = !$on8) ? $t8.replaceWith($e8) : $e8.replaceWith($t8);
    }
    if ($mask & 2) {
      $put($e7, "lastChild", "append").textContent = name;
      $put($e9, "firstChild", "prepend").textContent = name;
    }
    if ($mask & 1) {
      ($e10.lastChild || $e10).textContent = day;
      ($e11.lastChild || $e11).textContent = day;
      ($e12.lastChild || $e12).textContent = day;
      ($e13.lastChild || $e13).textContent = day;
    }
    if ($mask & 2) {
      ($e14.childNodes[1] || !$e14.textContent ? $e14 : $e14.lastChild).textContent = name;
    }
  };
  $e0.addEventListener("click", () => {
    try {
      ($dirty |= 1, day += 1); ($dirty |= 2, name += "x");
    } finally {
      $flush();
    }
  });
}

export function $Root($root) {
  const [names] = JSON.parse($root.dataset.p ?? $root.querySelector("[data-d]").textContent);
  let at = 0;
  const $flush = () => {
    (/#|FONT/.test($root.firstChild?.nodeName) || $root.prepend(""), $root.firstChild).textContent = names[at] ?? "";
  };
  $root.addEventListener("click", () => {
    (at += 1);
    $flush();
  });
}

export function $Picks($root) {
  let chosen = 0;
  const $e0 = $root.querySelectorAll("[data-r=zoql0]");
  const $flush = () => {
    $e0.forEach(($el) => {
      const i = +$el.dataset.i;
      const item = $el.dataset.v;
      (/#|FONT/.test($el.lastChild?.nodeName) || $el.append(""), $el.lastChild).textContent = chosen === i ? item : "";
    });
  };
  $root.addEventListener("click", ($ev) => {
    const $hit = $ev.target.closest("[data-r=zoql1]");
    if ($hit) {
      const i = +$hit.dataset.i;
      (chosen = i);
      $flush();
    }
  });
}

export function $Rows($root) {
  let rows = [{ id: 1, name: "a" }, { id: 2 }];
  const $t0 = $root.querySelector("[data-t=rkjr0]");
  const $k0 = (row) => row.id;
  const $fill0 = ($row, $key) => {
    $row.setAttribute("data-k", $key);
    let $v0 = $row, $v1 = $row;
    return (row) => {
      if ($v0 !== ($v0 = row.name ?? "")) (/#|FONT/.test($row.firstChild?.nodeName) || $row.prepend(""), $row.firstChild).textContent = $v0;
      if ($v1 !== ($v1 = row.id)) $row.lastChild.textContent = $v1;
    };
  };
  const $list0 = $reconcile($t0, () => rows, $k0, $fill0);
  const $at0 = ($el) => {
    const $key = $el.closest("[data-k]").dataset.k;
    let $it;
    rows.some(($x, $n) => `${$k0($x, $n)}` === $key && ($it = [$x, $n]));
    return $it;
  };
  const $flush = () => {
    $list0(0);
  };
  $root.addEventListener("click", ($ev) => {
    const $hit = $ev.target.closest("[data-r=rkjr2]");
    if ($hit) {
      const $it = $at0($hit);
      if ($it) {
        let [row] = $it;
        (rows = rows.map((other) => (other === row ? { ...row, name: `${row.name ?? ""}b` } : other)));
        $flush();
      }
    }
  });
}
