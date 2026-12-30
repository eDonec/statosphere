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
    ($e1.childNodes[1] ? $e1 : $e1.lastChild || $e1).textContent = count;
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
      ($el.childNodes[1] ? $el : $el.lastChild || $el).textContent = seen;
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

export function $Row($root) {
  const [$p0] = JSON.parse($root.dataset.p);
  let id = $p0;
  const $flush = () => {
    ($root.childNodes[1] || $root.querySelector("br") ? $root : $root.lastChild || $root).textContent = id;
  };
  $receive($root, ([$n0]) => {
    id = $n0;
    $flush();
  });
  $root.addEventListener("click", () => {
    $root.$given?.onOpen?.(id);
  });
}

export function $Gate($root) {
  const [$p0] = JSON.parse($root.dataset.p);
  let shut = $p0;
  const $own = ($el) => $el.parentElement.closest("[data-c=kmjw]") === $root;
  const $e0 = [...$root.querySelectorAll("[data-o=kmjw0]")].find($own);
  const $flush = () => {
    $root.setAttribute("title", shut ? "shut" : "open");
  };
  $receive($root, ([$n0]) => {
    shut = $n0;
    $flush();
  });
  $e0.$given = {
    get onClick() { return shut ? undefined : $root.$given?.onClick; },
  };
}

export function $Picker($root) {
  let picked = "none";
  function pick(value: string) {
    picked = value;
  }
  const $w_pick = (...$args) => $flush(pick(...$args));
  const $own = ($el) => $el.parentElement.closest("[data-c=ktcu]") === $root;
  const $e0 = [...$root.querySelectorAll("[data-o=ktcu0]")].filter($own);
  const $e1 = [...$root.querySelectorAll("[data-o=ktcu1]")].filter($own);
  const $e2 = [...$root.querySelectorAll("[data-o=ktcu2]")].find($own);
  const $e3 = [...$root.querySelectorAll("[data-o=ktcu3]")].find($own);
  const $e4 = [...$root.querySelectorAll("[data-r=ktcu4]")].find($own);
  const $flush = ($v) => {
    $push($e2, [picked]);
    $push($e3, [picked === "none"]);
    ($e4.childNodes[1] || $e4.querySelector("br") ? $e4 : $e4.lastChild || $e4).textContent = picked;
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
  $e2.$given = {
    onOpen: $w_pick,
  };
  $e3.$given = {
    onClick: () => $flush((picked = "none")),
  };
}

export function $Page($root) {
  const $own = ($el) => $el.parentElement.closest("[data-c=ynor]") === $root;
  const $e0 = [...$root.querySelectorAll("[data-o=ynor0]")].find($own);
  $e0.$given = {
    onOpen: (id) => console.log(id),
  };
}
