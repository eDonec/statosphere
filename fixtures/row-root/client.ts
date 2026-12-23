import { reconcile as $reconcile } from "stato:helper/reconcile";
import { $Item as $$Item } from "stato:part/input.tsx#Item";
import { $Name } from "stato:part/input.tsx#Name";
export function $Item($root) {
  let editing = false;
  const $e0 = $root.querySelector("[data-r=nyfm0]");
  const $flush = () => {
    $root.className = [(true) && "item", (editing) && "editing"].filter(Boolean).join(" ");
  };
  $e0.addEventListener("click", () => {
    (editing = !editing);
    $flush();
  });
}

export function $Todos($root) {
  const [$p0] = JSON.parse($root.dataset.p ?? [...$root.querySelectorAll("[data-d]")].at(-1).textContent);
  let todos = $p0;
  let strong = false;
  let $dirty = 0;
  const $e0 = $root.querySelector("[data-r=hqon0]");
  const $t1 = $root.querySelector("[data-t=hqon1]");
  const $t3 = $root.querySelector("[data-t=hqon3]");
  const $k1 = (todo) => todo.id;
  const $fill1 = ($row, todo) => {
    $$Item($row, { todo: todo });
  };
  const $k3 = (todo) => todo.id;
  const $fill3 = ($row, todo) => {
    $Name($row, { todo: todo, strong: strong });
  };
  const $flush = () => {
    const $mask = $dirty;
    $dirty = 0;
    if ($mask & 1) $reconcile($t1, todos, $k1, $fill1);
    if ($mask & 3) $reconcile($t3, todos, $k3, $fill3);
  };
  $dirty |= 1;
  $flush();
  $e0.addEventListener("click", () => {
    (todos = todos.toReversed(), $dirty |= 1); ($dirty |= 2, strong = true);
    $flush();
  });
}

export function $Search($root) {
  const [all, $o1] = JSON.parse([...$root.querySelectorAll("[data-d]")].at(-1).textContent);
  let query = "";
  const $e0 = $root.querySelector("[data-r=sxxz0]");
  const $e1 = $root.querySelectorAll("[data-r=sxxz1]");
  const $flush = () => {
    $e0.value = query;
    const $in1 = new Set(all.filter((todo) => todo.title.includes(query)).map(($i) => $e1[$o1[all.indexOf($i)]]));
    let $at1 = $e1[0]?.parentNode.firstElementChild;
    $e1.forEach(($el) => ($el.hidden = !$in1.has($el)));
    $in1.forEach(($el) => {
      while (!$in1.has($at1)) $at1 = $at1.nextElementSibling;
      if ($el !== $at1) $at1.before($el);
      $in1.delete($el);
    });
  };
  const $sync = () => {
    if (query !== (query = $e0.value)) $flush();
  };
  $sync();
  addEventListener("pageshow", $sync);
  $e0.addEventListener("input", (e) => {
    (query = e.currentTarget.value);
    $flush();
  });
}
