export function $Fields($root) {
  let seen = 0;
  const focusField = () => $e0.focus();
  const $e0 = $root.querySelector("[data-r=mrtw0]");
  const $e8 = $root.querySelector("[data-r=mrtw8]");
  const $r_note = $root.querySelector("[data-r=mrtw1]");
  const $r_items = [...$root.querySelectorAll("[data-r=mrtw2]")];
  const $r_parts = [...$root.querySelectorAll("[data-r=mrtw3],[data-r=mrtw4]")];
  const $flush = () => {
    $e8.textContent = seen;
  };
  $root.addEventListener("click", ($ev) => {
    const $hit = $ev.target;
    if ($hit.closest("[data-r=mrtw5]")) {
      focusField();
    } else if ($hit.closest("[data-r=mrtw6]")) {
      (seen = $r_items.length + $r_parts.length);
      $flush();
    } else if ($hit.closest("[data-r=mrtw7]")) {
      $root.title = [...$r_items, ...$r_parts].map((item) => item.textContent).join(" "); console.log({ note: $r_note });
    }
  });
}
