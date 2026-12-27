import { push as $push, receive as $receive } from "stato:helper/props";
export function $Button($root) {
  $receive($root, ([$l_disabled]) => {
    $root.toggleAttribute("disabled", !!($l_disabled));
  });
  $root.addEventListener("click", ($ev) => {
    $root.$given?.onClick?.($ev);
  });
}

export function $Counter($root) {
  let count = 0;
  const $e0 = $root.querySelector("[data-o=vdir0]");
  const $e1 = $root.querySelector("[data-r=vdir1]");
  const $flush = ($v) => {
    $push($e0, [count > 2]);
    $e1.textContent = count;
    return $v;
  };
  $e0.$given = {
    onClick: () => $flush(count++),
  };
}

export function $Choice($root) {
  const [value] = JSON.parse($root.dataset.p ?? [...$root.querySelectorAll("[data-d]")].at(-1).textContent);
  $root.addEventListener("click", () => {
    $root.$given?.onPick?.(value);
  });
}

export function $Picker($root) {
  let picked = "none";
  function pick(value: string) {
    picked = value;
  }
  const $w_pick = (...$args) => $flush(pick(...$args));
  const $e0 = $root.querySelectorAll("[data-o=ktcu0]");
  const $e1 = $root.querySelectorAll("[data-o=ktcu1]");
  const $e2 = $root.querySelector("[data-r=ktcu2]");
  const $flush = ($v) => {
    $e2.textContent = picked;
    return $v;
  };
  $e0.forEach(($el) => {
    $el.$given = {
      onPick: $w_pick,
    };
  });
  $e1.forEach(($el) => {
    const value = $el.dataset.v;
    $el.$given = {
      onClick: () => $flush(pick(value)),
    };
  });
}
