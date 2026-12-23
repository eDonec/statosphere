import { push as $push, receive as $receive } from "stato:helper/props";
export function $Amount($root) {
  $receive($root, ([count]) => {
    $root.hidden = count === 0;
    $root.textContent = count;
  });
}

export function $Total($root) {
  let count = $root;
  let $dirty = 0;
  const $e0 = $root.querySelector("[data-o=znrc0]");
  const $flush = () => {
    const $mask = $dirty;
    $dirty = 0;
    if ($mask & 1) {
      $push($e0, [count * 2]);
    }
  };
  $receive($root, ([$n0]) => {
    Object.is(count, count = $n0) || ($dirty |= 1);
    $flush();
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
