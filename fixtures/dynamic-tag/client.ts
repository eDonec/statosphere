export function $Panel($root) {
  let open = false;
  const $e0 = $root.querySelector("[data-r=rtlw0]");
  const $e1 = $root.querySelector("[data-r=rtlw1]");
  const $flush = () => {
    $e0.ariaExpanded = open;
    $e1.hidden = !open;
  };
  $e0.addEventListener("click", () => {
    (open = !open);
    $flush();
  });
}
