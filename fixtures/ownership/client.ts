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
  const $e0 = $root.querySelector("[data-r=wgdd0]");
  const $flush = () => {
    ($e0.childNodes[1] ? $e0 : $e0.lastChild || $e0).textContent = n;
  };
  $e0.addEventListener("click", () => {
    (n += 1);
    $flush();
  });
}

export function $Tally($root) {
  let count = 0;
  const $e2 = $root.querySelectorAll("[data-r=jwke2]");
  const $flush = () => {
    $e2.forEach(($el) => {
      ($el.childNodes[1] ? $el : $el.lastChild || $el).textContent = count;
    });
  };
  $root.addEventListener("click", ($ev) => {
    const $hit = $ev.target;
    if ($hit.closest("[data-r=jwke0]")) {
      (count += 1);
      $flush();
    } else if ($hit.closest("[data-r=jwke1]")) {
      (count = 0);
      $flush();
    }
  });
}

export function $Menu($root) {
  let last = "none";
  const $own = ($el) => $el.closest("[data-c=ubpt]") === $root;
  const $e1 = [...$root.querySelectorAll("[data-r=ubpt1]")].find($own);
  const $flush = () => {
    ($e1.childNodes[1] || $e1.querySelector("br") ? $e1 : $e1.lastChild || $e1).textContent = last;
  };
  $root.addEventListener("click", ($ev) => {
    const $hit = $ev.composedPath().find(($el) => $el.matches?.("[data-r=ubpt0]") && $own($el));
    if ($hit) {
      const item = $hit.dataset.v;
      (last = item);
      $flush();
    }
  });
}

export function $Tree($root) {
  let hits = 0;
  const $own = ($el) => $el.closest("[data-c=cdkn]") === $root;
  const $e1 = [...$root.querySelectorAll("[data-r=cdkn1]")].find($own);
  const $flush = () => {
    ($e1.childNodes[1] ? $e1 : $e1.lastChild || $e1).textContent = hits;
  };
  $root.addEventListener("click", ($ev) => {
    let $hit;
    if (($hit = $ev.composedPath().find(($el) => $el.matches?.("[data-r=cdkn0]") && $own($el)))) {
      (hits += 1);
      $flush();
    } else if (($hit = $ev.composedPath().find(($el) => $el.matches?.("[data-r=cdkn2]") && $own($el)))) {
      (hits = 0);
      $flush();
    }
  });
}
