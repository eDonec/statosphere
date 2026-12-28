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
  const [titles, $p1] = JSON.parse($root.dataset.p ?? [...$root.querySelectorAll("[data-d]")].at(-1).textContent);
  let at = 0;
  const $own = ($el) => $el.closest("[data-c=vads]") === $root;
  const $e0 = [...$root.querySelectorAll("[data-r=vads0]")].find($own);
  const $e1 = [...$root.querySelectorAll("[data-r=vads1]")].find($own);
  const $flush = () => {
    $e0.textContent = titles[at];
    $e1.textContent = $p1[at]?.text;
  };
  $e0.addEventListener("click", () => {
    (at += 1);
    $flush();
  });
}

export function $Rows($root) {
  let at = 0;
  const $own = ($el) => $el.closest("[data-c=rkjr]") === $root;
  const $e0 = [...$root.querySelectorAll("[data-r=rkjr0]")].filter($own);
  const $flush = () => {
    $e0.forEach(($el) => {
      const [$p0_0] = JSON.parse($el.dataset.v);
      $el.textContent = $p0_0[at]?.file;
    });
  };
  $root.addEventListener("click", ($ev) => {
    const $hit = $ev.composedPath().find(($el) => $el.matches?.("[data-r=rkjr0]") && $own($el));
    if ($hit) {
      (at += 1);
      $flush();
    }
  });
}
