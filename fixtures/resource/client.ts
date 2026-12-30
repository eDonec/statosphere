import { reconcile as $reconcile, text as $text } from "stato:helper/reconcile";
const read = (response: Response): Promise<Product[]> => response.json() as Promise<Product[]>;

export function $Products($root) {
  const [category, $p1] = JSON.parse($root.dataset.p ?? $root.querySelector("[data-d]").textContent);
  let asked = 0;
  let $rv_products = $p1;
  let $rl_products = false;
  let $re_products;
  let $dirty = 0;
  let $busy;
  let $rc_products;
  const $rf_products = async () => {
    $rc_products?.abort();
    const $c = ($rc_products = new AbortController());
    (Object.is($rl_products, $rl_products = true) || ($dirty |= 4));
    let $error;
    try {
      const $x = await (({ signal }) => fetch(`/api/products?c=${category}`, { signal }).then(read))({ signal: $c.signal });
      if ($c === $rc_products) (Object.is($rv_products, $rv_products = $x) || ($dirty |= 2));
    } catch ($x) {
      await 0;
      $error = $x;
    }
    if ($c === $rc_products) {
      ($dirty |= 8, $re_products = $error);
      $rc_products = undefined;
      (Object.is($rl_products, $rl_products = false) || ($dirty |= 4));
      $flush();
    }
  };
  const $e0 = $root.querySelector("[data-r=cpbc0]");
  const $e2 = $root.querySelector("[data-r=cpbc2]");
  const $t3 = $root.querySelector("[data-t=cpbc3]");
  const $e3 = $t3.content.firstElementChild;
  let $on3 = false;
  const $t4 = $root.querySelector("[data-t=cpbc4]");
  const $k4 = (p) => p.id;
  const $fill4 = ($row) => {
    let $v0 = $row;
    return (p) => {
      if ($v0 !== ($v0 = p.name)) $text($row, $v0);
    };
  };
  const $list4 = $reconcile($t4, () => $rv_products, $k4, $fill4);
  const $flush = () => {
    if ($busy) return;
    $busy = 1;
    try {
      do {
        const $mask = $dirty;
        $dirty = 0;
        if ($mask & 4) {
          $root.ariaBusy = $rl_products;
        }
        if ($mask & 1) {
          $text($e2, asked);
        }
        if ($mask & 8) {
          if (!!($re_products) !== $on3) ($on3 = !$on3) ? $t3.replaceWith($e3) : $e3.replaceWith($t3);
        }
        if ($mask & 2) $list4(0);
        if ($mask & 16) {
          $rf_products();
        }
        if ($mask & 22) {
          document.title = $rl_products ? "Loading" : `${$rv_products.length} products`;
        }
      } while ($dirty);
    } finally {
      $busy = 0;
    }
  };
  $e0.addEventListener("click", () => {
    $rf_products();
    $flush();
  });
  $root.addEventListener("click", ($ev) => {
    const $hit = $ev.target.closest("[data-r=cpbc1]");
    if ($hit) {
      try {
        ($dirty |= 1, asked += 1);
          void $rf_products();
      } finally {
        $flush();
      }
    }
  });
  $dirty = 16;
  $flush();
}

export function $Search($root) {
  let query = "";
  let open = false;
  let $rv_found;
  let $dirty = 0;
  let $busy, $live;
  let $rc_found;
  const $rf_found = async () => {
    $rc_found?.abort();
    const $c = ($rc_found = new AbortController());
    try {
      const $x = await (({ signal }) => fetch(`/api/search?q=${encodeURIComponent(query)}`, { signal }).then(read))({ signal: $c.signal });
      if ($c === $rc_found) ($dirty |= 4, $rv_found = $x);
    } catch {
      await 0;
    }
    if ($c === $rc_found) {
      $rc_found = undefined;
      $flush();
    }
  };
  const $e0 = $root.querySelector("[data-r=sxxz0]");
  const $e1 = $root.querySelector("[data-r=sxxz1]");
  const $t2 = $root.querySelector("[data-t=sxxz2]");
  const $e2 = $t2.content.firstElementChild;
  let $on2 = false;
  const $t3 = $e2.querySelector("[data-t=sxxz3]");
  const $k3 = (p) => p.id;
  const $fill3 = ($row) => {
    let $v0 = $row;
    return (p) => {
      if ($v0 !== ($v0 = p.name)) $text($row, $v0);
    };
  };
  const $list3 = $reconcile($t3, () => $rv_found, $k3, $fill3);
  const $flush = () => {
    if ($busy) return;
    $busy = 1;
    try {
      do {
        const $mask = $dirty;
        $dirty = 0;
        if ($mask & 1) {
          $e0.value = query;
        }
        if ($mask & 2) {
          $text($e1, open ? "Hide" : "Show");
        }
        let $m2 = $mask;
        if ($mask & 4) {
          if (!!($rv_found) !== $on2) {
            $m2 = -1;
            ($on2 = !$on2) ? $t2.replaceWith($e2) : $e2.replaceWith($t2);
          }
        }
        if ($on2) {
          if ($m2 & 2) {
            $e2.hidden = !open;
          }
          if ($m2 & 4) $list3(0);
        }
        if ($live && $mask & 33) {
          $rf_found();
        }
      } while ($dirty);
    } finally {
      $busy = 0;
    }
  };
  const $sync = () => {
    if (query !== (query = $e0.value)) $dirty |= 1;
    if ($dirty) $flush();
  };
  $sync();
  addEventListener("pageshow", $sync);
  $e0.addEventListener("input", (e) => {
    ((Object.is(query, query = e.currentTarget.value) || ($dirty |= 1)));
    $flush();
  });
  $e1.addEventListener("click", () => {
    (($dirty |= 2, open = !open));
    $flush();
  });
  $dirty = $live = 32;
  $flush();
}

export function $Report($root) {
  let $rv_report = "";
  let $rc_report;
  const $rf_report = async () => {
    $rc_report?.abort();
    const $c = ($rc_report = new AbortController());
    try {
      const $x = await (({ signal }) => fetch("/api/report", { signal }).then((response) => response.text()))({ signal: $c.signal });
      if ($c === $rc_report) $rv_report = $x;
    } catch {
      await 0;
    }
    if ($c === $rc_report) {
      $rc_report = undefined;
      $flush();
    }
  };
  const $e0 = $root.querySelector("[data-r=oehh0]");
  const $e1 = $root.querySelector("[data-r=oehh1]");
  const $flush = () => {
    ($e1.childNodes[1] || $e1.querySelector("br") ? $e1 : $e1.lastChild || $e1).textContent = $rv_report;
  };
  $e0.addEventListener("click", () => {
    $rf_report();
    $flush();
  });
}
