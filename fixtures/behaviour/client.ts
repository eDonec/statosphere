export function $Beep($root) {
  let beeps = 0;
  const $e0 = $root.querySelector("[data-r=vqka0]");
  const $flush = () => {
    ($e0.lastChild || $e0).textContent = beeps;
  };
  $e0.addEventListener("click", () => {
    (beeps += 1);
    $flush();
  });
}
