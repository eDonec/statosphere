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
    ($e0.childNodes[1] || !$e0.textContent ? $e0 : $e0.lastChild).textContent = shout(text);
  };
  $e0.addEventListener("click", () => {
    change(2);
    $flush();
  });
}
