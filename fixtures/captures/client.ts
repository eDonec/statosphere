const prefix = "#";

export function $Captures($root) {
  const [$p0, $p1, $p2, whole, $p4] = JSON.parse($root.dataset.p ?? $root.querySelector("[data-d]").textContent);
  let msg = $p0;
  let count = 0;
  const $e8 = $root.querySelector("[data-r=iuak8]");
  const $flush = () => {
    ($e8.childNodes[1] || $e8.querySelector("br") ? $e8 : $e8.lastChild || $e8).textContent = msg;
  };
  $root.addEventListener("click", ($ev) => {
    const $in = ($n) => $ev.target.closest("[data-r=iuak" + $n + "]");
    let $hit;
    if ($in(0)) {
      (msg = prefix + $p1);
      $flush();
    } else if ($in(1)) {
      (msg = $p2.toUpperCase());
      $flush();
    } else if ($in(2)) {
      (msg = String(whole.a) + JSON.stringify(whole));
      $flush();
    } else if ($in(3)) {
      try {
        (msg = String((count += 1)));
      } finally {
        $flush();
      }
    } else if ($in(4)) {
      (msg = $p4);
      $flush();
    } else if (($hit = $in(5))) {
      const $p5_0 = $hit.dataset.v;
      (msg = $p5_0);
      $flush();
    } else if (($hit = $in(6))) {
      const $p6_0 = +$hit.dataset.v;
      (msg = String($p6_0));
      $flush();
    } else if (($hit = $in(7))) {
      const i = +$hit.dataset.i;
      const [$p7_0, $p7_1] = JSON.parse($hit.dataset.v);
      (msg = `${i}: ${$p7_0} ${$p7_1}`);
      $flush();
    }
  });
}
