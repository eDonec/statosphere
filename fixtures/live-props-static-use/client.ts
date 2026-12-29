import { push as $push, receive as $receive } from "stato:helper/props";
export function $Amount($root) {
  $receive($root, ([count], [$node = $root, $more] = $root.childNodes) => {
    $root.hidden = count === 0;
    ($more ? $root : $node).textContent = count;
  });
}

export function $Total($root) {
  const $e0 = $root.querySelector("[data-o=znrc0]");
  $receive($root, ([count]) => {
    $push($e0, [count * 2]);
  });
}

export function $Stepper($root) {
  let count = 1;
  const $own = ($el) => $el.parentElement.closest("[data-c=hpkl]") === $root;
  const $e0 = [...$root.querySelectorAll("[data-r=hpkl0]")].find($own);
  const $e1 = [...$root.querySelectorAll("[data-o=hpkl1]")].find($own);
  const $flush = () => {
    $push($e1, [count]);
  };
  $e0.addEventListener("click", () => {
    count++;
    $flush();
  });
}
