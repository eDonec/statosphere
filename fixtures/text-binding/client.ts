export function $Clicks($root) {
  let count = 0;
  const $own = ($el) => $el.closest("[data-c=oqol]") === $root;
  const $e0 = [...$root.querySelectorAll("[data-r=oqol0]")].find($own);
  const $e1 = [...$root.querySelectorAll("[data-r=oqol1]")].find($own);
  const $e2 = [...$root.querySelectorAll("[data-r=oqol2]")].filter($own);
  const $e3 = [...$root.querySelectorAll("[data-r=oqol3]")].find($own);
  const $flush = () => {
    $e0.textContent = count;
    $e1.textContent = count;
    $e2.forEach(($el) => {
      $el.textContent = count;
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
      $el.textContent = sel === i ? "on" : "off";
    });
    $e2.forEach(($el) => {
      const $p2_0 = +$el.dataset.v;
      $el.textContent = sel + $p2_0;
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
