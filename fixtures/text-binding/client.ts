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
