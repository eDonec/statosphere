export function $Clicks($root) {
  let count = 0;
  const $text = ($el, $value) => {
    ($el.childNodes[1] || $el.querySelector("br") ? $el : $el.lastChild || $el).textContent = $value;
  };
  const $one = ($n) => $root.querySelector("[data-r=oqol" + $n + "]");
  const $e0 = $one(0);
  const $e1 = $one(1);
  const $e2 = $root.querySelectorAll("[data-r=oqol2]");
  const $e3 = $one(3);
  const $flush = () => {
    $text($e0, count);
    $text($e1, count);
    $e2.forEach(($el) => {
      $text($el, count);
    });
  };
  $e3.addEventListener("click", () => {
    (count += 1);
    $flush();
  });
}

export function $Picks($root) {
  let sel = 0;
  const $text = ($el, $value) => {
    ($el.childNodes[1] || $el.querySelector("br") ? $el : $el.lastChild || $el).textContent = $value;
  };
  const $e1 = $root.querySelectorAll("[data-r=zoql1]");
  const $e2 = $root.querySelectorAll("[data-r=zoql2]");
  const $flush = () => {
    $e1.forEach(($el) => {
      const i = +$el.dataset.i;
      $text($el, sel === i ? "on" : "off");
    });
    $e2.forEach(($el) => {
      const $p2_0 = +$el.dataset.v;
      $text($el, sel + $p2_0);
    });
  };
  $root.addEventListener("click", ($ev) => {
    const $hit = $ev.target.closest("[data-r=zoql0]");
    if ($hit) {
      const i = +$hit.dataset.i;
      (sel = i);
      $flush();
    }
  });
}
