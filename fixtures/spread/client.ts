export function $Toggle($root) {
  let on = false;
  const $flush = () => {
    $root.className = on ? "on" : "off";
  };
  $root.addEventListener("click", () => {
    (on = !on);
    $flush();
  });
}
