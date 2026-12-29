export function $Picker($root) {
  const [[$p0], [note], [big]] = JSON.parse($root.dataset.p ?? $root.querySelector("[data-d]").textContent);
  let date = $p0;
  let other;
  let last = undefined;
  let $dirty = 0;
  const $one = ($n) => $root.querySelector("[data-r=ktcu" + $n + "]");
  const $e0 = $one(0);
  const $e1 = $one(1);
  const $e3 = $one(3);
  const $flush = () => {
    const $mask = $dirty;
    $dirty = 0;
    if ($mask & 1) {
      (date === undefined ? note : date) == null || (date === undefined ? note : date) === false ? $e0.removeAttribute("title") : $e0.setAttribute("title", (date === undefined ? note : date) === true ? "" : date === undefined ? note : date);
      $e0.textContent = date ?? "Pick a date";
    }
    if ($mask & 2) {
      $e1.textContent = other ?? "none";
    }
    if ($mask & 4) {
      $e3.textContent = last === undefined ? "no note" : last;
    }
  };
  $root.addEventListener("click", ($ev) => {
    let $hit;
    if ($ev.target.closest("[data-r=ktcu0]")) {
      try {
        ($dirty |= 1, date = undefined); (other = String(big), $dirty |= 2);
      } finally {
        $flush();
      }
    } else if (($hit = $ev.target.closest("[data-r=ktcu2]"))) {
      const [[$p2_0]] = JSON.parse($hit.dataset.v);
      (($dirty |= 4, last = $p2_0));
      $flush();
    }
  });
}
