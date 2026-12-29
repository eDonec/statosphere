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

export function $Panel($root) {
  let open = false;
  const $flush = () => {
    $root.ariaExpanded = open;
  };
  $root.addEventListener("dblclick", () => {
    (open = !open);
    $flush();
  });
}
