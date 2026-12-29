export function $Tabs($root) {
  let selected = 0;
  const $e0 = $root.querySelectorAll("[data-r=dyur0]");
  const $e1 = $root.querySelectorAll("[data-r=dyur1]");
  const $flush = () => {
    $e0.forEach(($el) => {
      const i = +$el.dataset.i;
      $el.ariaSelected = selected === i;
      $el.tabIndex = selected === i ? 0 : -1;
    });
    $e1.forEach(($el) => {
      const i = +$el.dataset.i;
      $el.toggleAttribute("hidden", !!(selected !== i));
    });
  };
  $root.addEventListener("click", ($ev) => {
    const $hit = $ev.target.closest("[data-r=dyur0]");
    if ($hit) {
      const i = +$hit.dataset.i;
      (selected = i);
      $flush();
    }
  });
}
