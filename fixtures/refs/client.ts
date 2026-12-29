export function $Fields($root) {
  let seen = 0;
  const focusField = () => $e0.focus();
  const $e0 = $root.querySelector("[data-r=mrtw0]");
  const $e8 = $root.querySelector("[data-r=mrtw8]");
  const $r_note = $root.querySelector("[data-r=mrtw1]");
  const $r_items = [...$root.querySelectorAll("[data-r=mrtw2]")];
  const $r_parts = [...$root.querySelectorAll("[data-r=mrtw3],[data-r=mrtw4]")];
  const $flush = () => {
    ($e8.childNodes[1] ? $e8 : $e8.lastChild || $e8).textContent = seen;
  };
  $root.addEventListener("click", ($ev) => {
    const $in = ($n) => $ev.target.closest("[data-r=mrtw" + $n + "]");
    if ($in(5)) {
      focusField();
    } else if ($in(6)) {
      (seen = $r_items.length + $r_parts.length);
      $flush();
    } else if ($in(7)) {
      $root.title = [...$r_items, ...$r_parts].map((item) => item.textContent).join(" "); console.log({ note: $r_note });
    }
  });
}
