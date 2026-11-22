export function $Panel($root) {
  let open = true;
  const $own = ($el) => $el.closest("[data-c]") === $root;
  const $e0 = [...$root.querySelectorAll("[data-r=rtlw0]")].find($own);
  const $e1 = [...$root.querySelectorAll("[data-r=rtlw1]")].find($own);
  const $flush = () => {
    $e0.ariaExpanded = open;
    $e1.hidden = !open;
  };
  $e0.addEventListener("click", () => {
    (open = !open);
    $flush();
  });
}

export function $Badge($root) {
  let n = 0;
  const $own = ($el) => $el.closest("[data-c]") === $root;
  const $e0 = [...$root.querySelectorAll("[data-r=wgdd0]")].find($own);
  const $flush = () => {
    $e0.textContent = n;
  };
  $e0.addEventListener("click", () => {
    (n += 1);
    $flush();
  });
}
