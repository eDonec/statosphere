import { undo } from "./actions.ts";
function show(this: unknown, event: Event) {
  document.title = event.type;
}

export function $Bar($root) {
  const $e0 = $root.querySelector("[data-r=qfqa0]");
  const $e1 = $root.querySelector("[data-r=qfqa1]");
  $e0.addEventListener("click", undo);
  $e1.addEventListener("click", show);
}

export function $Slides($root) {
  const [titles, $p1] = JSON.parse($root.dataset.p ?? $root.querySelector("[data-d]").textContent);
  let at = 0;
  const $text = ($el, $value) => {
    ($el.childNodes[1] || $el.querySelector("br") ? $el : $el.lastChild || $el).textContent = $value;
  };
  const $e0 = $root.querySelector("[data-r=vads0]");
  const $e1 = $root.querySelector("[data-r=vads1]");
  const $flush = () => {
    $text($e0, titles[at]);
    $text($e1, $p1[at]?.text);
  };
  $e0.addEventListener("click", () => {
    (at += 1);
    $flush();
  });
}

export function $Rows($root) {
  let at = 0;
  const $e0 = $root.querySelectorAll("[data-r=rkjr0]");
  const $flush = () => {
    $e0.forEach(($el) => {
      const [$p0_0] = JSON.parse($el.dataset.v);
      ($el.childNodes[1] || $el.querySelector("br") ? $el : $el.lastChild || $el).textContent = $p0_0[at]?.file;
    });
  };
  $root.addEventListener("click", ($ev) => {
    const $hit = $ev.target.closest("[data-r=rkjr0]");
    if ($hit) {
      (at += 1);
      $flush();
    }
  });
}
