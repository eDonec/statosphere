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
    ($e1.lastChild || $e1).textContent = count;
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

export function $Detail($root) {
  const [id] = JSON.parse($root.dataset.p ?? [...$root.querySelectorAll("[data-d]")].at(-1).textContent);
  let seen = 0;
  const $own = ($el) => $el.closest("[data-c=klgj]") === $root;
  const $e0 = [...$root.querySelectorAll("[data-r=klgj0]")].filter($own);
  const $e1 = [...$root.querySelectorAll("[data-r=klgj1]")].find($own);
  const $flush = () => {
    $e0.forEach(($el) => {
      ($el.lastChild || $el).textContent = seen;
    });
  };
  $root.addEventListener("click", () => {
    (seen += 1);
    $flush();
  });
  $e1.addEventListener("click", (event) => {
    $root.$given?.onOpen?.(id, event.isTrusted);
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
    ($e2.childNodes[1] || !$e2.textContent ? $e2 : $e2.lastChild).textContent = picked;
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

export function $Page($root) {
  const $own = ($el) => $el.parentElement.closest("[data-c=ynor]") === $root;
  const $e0 = [...$root.querySelectorAll("[data-o=ynor0]")].find($own);
  $e0.$given = {
    onOpen: (id) => console.log(id),
  };
}
