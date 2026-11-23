export function $Switch($root) {
  let flips = 0;
  const $e0 = $root.querySelector("[data-r=yapu0]");
  const $e1 = $root.querySelector("[data-r=yapu1]");
  const $flush = () => {
    $e1.textContent = flips;
  };
  $e0.addEventListener("click", ($ev) => {
    (function () { this.classList.toggle("on"); flips += 1; }).call($e0, $ev);
    $flush();
  });
}

export function $Rows($root) {
  let picks = 0;
  const $e1 = $root.querySelector("[data-r=rkjr1]");
  const $flush = () => {
    $e1.textContent = picks;
  };
  $root.addEventListener("click", ($ev) => {
    const $hit = $ev.target.closest("[data-r=rkjr0]");
    if ($hit) {
      (async function () { this.classList.toggle("on"); picks += 1; }).call($hit, $ev);
      $flush();
    }
  });
}
