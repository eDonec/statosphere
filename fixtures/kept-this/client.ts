export function $Switch($root) {
  let flips = 0;
  const $e0 = $root.querySelector("[data-r=yapu0]");
  const $e1 = $root.querySelector("[data-r=yapu1]");
  const $flush = () => {
    ($e1.childNodes[1] ? $e1 : $e1.lastChild || $e1).textContent = flips;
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
    ($e1.childNodes[1] ? $e1 : $e1.lastChild || $e1).textContent = picks;
  };
  $root.addEventListener("click", ($ev) => {
    const $hit = $ev.target.closest("[data-r=rkjr0]");
    if ($hit) {
      (async function () { this.classList.toggle("on"); picks += 1; }).call($hit, $ev);
      $flush();
    }
  });
}

export function $Pair($root) {
  let n = 0;
  const $e2 = $root.querySelector("[data-r=oogn2]");
  const $flush = () => {
    ($e2.childNodes[1] ? $e2 : $e2.lastChild || $e2).textContent = n;
  };
  $root.addEventListener("click", ($ev) => {
    let $hit;
    if (($hit = $ev.target.closest("[data-r=oogn0]"))) {
      (function () { this.classList.toggle("on"); n += 1; }).call($hit, $ev);
      $flush();
    } else if ($ev.target.closest("[data-r=oogn1]")) {
      (n -= 1);
      $flush();
    }
  });
}

export function $Mark($root) {
  let marks = 0;
  function mark(this: HTMLElement) {
    const toggle = () => this.classList.toggle("on");
    toggle();
    marks += 1;
  }
  const $e0 = $root.querySelector("[data-r=hgng0]");
  const $e1 = $root.querySelector("[data-r=hgng1]");
  const $flush = () => {
    ($e1.childNodes[1] ? $e1 : $e1.lastChild || $e1).textContent = marks;
  };
  $e0.addEventListener("click", ($ev) => {
    mark.call($e0, $ev);
    $flush();
  });
}
