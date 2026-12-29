function shout(value: string | number): string {
  return `${value}!`;
}

export function $Page($root) {
  let text = "a";
  function change(value: string | number) {
    text = shout(String(value));
  }
  const $e0 = $root.querySelector("[data-r=ynor0]");
  const $flush = () => {
    $e0.textContent = shout(text);
  };
  $e0.addEventListener("click", () => {
    change(2);
    $flush();
  });
}
