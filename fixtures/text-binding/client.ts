export function $Clicks($root) {
  let count = 0;
  const $one = ($n) => $root.querySelector("[data-r=oqol" + $n + "]");
  const $e0 = $one(0);
  const $e1 = $one(1);
  const $e2 = $root.querySelectorAll("[data-r=oqol2]");
  const $e3 = $one(3);
  const $flush = () => {
    ($e0.lastChild || $e0).textContent = count;
    ($e1.lastChild || $e1).textContent = count;
    $e2.forEach(($el) => {
      ($el.lastChild || $el).textContent = count;
    });
  };
  $e3.addEventListener("click", () => {
    (count += 1);
    $flush();
  });
}

export function $Picks($root) {
  let sel = 0;
  const $e1 = $root.querySelectorAll("[data-r=zoql1]");
  const $e2 = $root.querySelectorAll("[data-r=zoql2]");
  const $flush = () => {
    $e1.forEach(($el) => {
      const i = +$el.dataset.i;
      ($el.childNodes[1] || !$el.textContent ? $el : $el.lastChild).textContent = sel === i ? "on" : "off";
    });
    $e2.forEach(($el) => {
      const $p2_0 = +$el.dataset.v;
      ($el.lastChild || $el).textContent = sel + $p2_0;
    });
  };
  $root.addEventListener("click", ($ev) => {
    const $hit = $ev.target.closest("[data-r=zoql0]");
    if ($hit) {
      const i = +$hit.dataset.i;
      (sel = i);
      $flush();
    }
  });
}
