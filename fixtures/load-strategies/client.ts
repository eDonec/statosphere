export function $Toggle($root) {
  let on = false;
  const $flush = () => {
    $root.ariaPressed = on;
  };
  $root.addEventListener("click", () => {
    (on = !on);
    $flush();
  });
}
