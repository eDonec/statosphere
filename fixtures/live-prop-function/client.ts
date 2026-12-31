import { push as $push, receive as $receive } from "stato:helper/props";
export function $Called($root) {
  const [mark] = JSON.parse($root.dataset.p);
  let value;
  function label() {
    return `${value.toUpperCase()}${mark}`;
  }
  const title = () => label().trim();
  $receive($root, ([$g0]) => {
    value = $g0;
    $root.setAttribute("title", title());
    ($root.childNodes[1] || $root.querySelector("br") ? $root : $root.lastChild || $root).textContent = label();
  });
}

export function $Rest($root) {
  let $l_value;
  const label = () => $l_value.toUpperCase();
  $receive($root, ([$g0]) => {
    $l_value = $g0;
    ($root.childNodes[1] || $root.querySelector("br") ? $root : $root.lastChild || $root).textContent = label();
  });
}

export function $Page($root) {
  let value = "a";
  const $e0 = $root.querySelector("[data-r=ynor0]");
  const $e1 = $root.querySelector("[data-o=ynor1]");
  const $e2 = $root.querySelector("[data-o=ynor2]");
  const $flush = () => {
    $push($e1, [value]);
    $push($e2, [value]);
  };
  $e0.addEventListener("click", () => {
    (value += "b");
    $flush();
  });
}
