export function $Meter($root) {
  let count = 0;
  const $e0 = $root.querySelectorAll("[data-r=dxjp0]");
  const $flush = () => {
    $e0.forEach(($el) => {
      ($el.childNodes[1] ? $el : $el.lastChild || $el).textContent = count;
    });
  };
  $root.addEventListener("click", () => {
    (count += 1);
    $flush();
  });
}
