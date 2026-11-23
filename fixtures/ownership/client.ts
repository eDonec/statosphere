export function $Panel($root) {
  let open = true;
  const $own = ($el) => $el.closest("[data-c=rtlw]") === $root;
  const $e0 = [...$root.querySelectorAll("[data-r=rtlw0]")].find($own);
  const $e1 = [...$root.querySelectorAll("[data-r=rtlw1]")].find($own);
  const $flush = () => {
    $e0.ariaExpanded = open;
    $e1.hidden = !open;
  };
  $e0.addEventListener("click", () => {
    (open = !open);
    $flush();
  });
}

export function $Badge($root) {
  let n = 0;
  const $own = ($el) => $el.closest("[data-c=wgdd]") === $root;
  const $e0 = [...$root.querySelectorAll("[data-r=wgdd0]")].find($own);
  const $flush = () => {
    $e0.textContent = n;
  };
  $e0.addEventListener("click", () => {
    (n += 1);
    $flush();
  });
}

export function $Tally($root) {
  let count = 0;
  const $own = ($el) => $el.closest("[data-c=jwke]") === $root;
  const $e2 = [...$root.querySelectorAll("[data-r=jwke2]")].filter($own);
  const $flush = () => {
    $e2.forEach(($el) => {
      $el.textContent = count;
    });
  };
  $root.addEventListener("click", ($ev) => {
    let $hit;
    if (($hit = $ev.target.closest("[data-r=jwke0]")) && $own($hit)) {
      (count += 1);
      $flush();
    } else if (($hit = $ev.target.closest("[data-r=jwke1]")) && $own($hit)) {
      (count = 0);
      $flush();
    }
  });
}
