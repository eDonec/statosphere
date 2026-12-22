export function $Ending($root) {
  let status = "idle";
  const $e2 = $root.querySelector("[data-r=wldj2]");
  const $flush = () => {
    $e2.textContent = status;
  };
  $root.addEventListener("click", ($ev) => {
    const $hit = $ev.target;
    if ($hit.closest("[data-r=wldj0]")) {
      (async () => { try { try { return await fetch("/late"); } finally { status = "returned"; } } finally { $flush(); } })($ev);
    } else if ($hit.closest("[data-r=wldj1]")) {
      try {
        try { throw new Error("stop"); } finally { status = "thrown"; }
      } finally {
        $flush();
      }
    }
  });
}
