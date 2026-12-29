import { push as $push, receive as $receive } from "stato:helper/props";
export function $Panel($root) {
  const [defaultOpen] = JSON.parse($root.dataset.p);
  $receive($root, ([open]) => {
    $root.toggleAttribute("open", !!(open ?? defaultOpen));
  });
}

export function $Controlled($root) {
  let open = false;
  const $e0 = $root.querySelector("[data-r=ksmy0]");
  const $e1 = $root.querySelector("[data-o=ksmy1]");
  const $flush = () => {
    $push($e1, [open]);
  };
  $e0.addEventListener("click", () => {
    (open = !open);
    $flush();
  });
}
