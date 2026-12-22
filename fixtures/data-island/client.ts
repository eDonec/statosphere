export function $Note($root) {
  const [text] = JSON.parse($root.dataset.p ?? $root.querySelector("[data-d]").textContent);
  let copied = false;
  const $e0 = $root.querySelector("[data-r=pxod0]");
  const $flush = () => {
    $e0.disabled = copied;
  };
  $e0.addEventListener("click", () => {
    copied = text !== "";
    $flush();
  });
}

export function $Meter($root) {
  const [value] = JSON.parse($root.dataset.p);
  let shown = false;
  const $flush = () => {
    $root.ariaPressed = shown;
  };
  $root.addEventListener("click", () => {
    (shown = value > 1);
    $flush();
  });
}
