import { safeUrl as $safeUrl } from "stato:helper/safe-url";
export function $Media($root) {
  const [[plan], $p1] = JSON.parse($root.dataset.p ?? $root.querySelector("[data-d]").textContent);
  let step = 0;
  const $one = ($n) => $root.querySelector("[data-r=qooh" + $n + "]");
  const $e0 = $one(0);
  const $e1 = $one(1);
  const $e2 = $one(2);
  const $e3 = $one(3);
  const $e4 = $one(4);
  const $e5 = $one(5);
  const $e6 = $one(6);
  const $flush = () => {
    { let $u = step > 1 ? undefined : "/plan.html"; if (($u ?? false) === false) $e1.removeAttribute("src"); else if (($u = $safeUrl($u === true ? "" : `${$u}`, 0)) !== $e1.getAttribute("src")) $e1.setAttribute("src", $u); }
    { let $u = step > 0 ? plan : null; if (($u ?? false) === false) $e2.removeAttribute("src"); else if (($u = $safeUrl($u === true ? "" : `${$u}`, 0)) !== $e2.getAttribute("src")) $e2.setAttribute("src", $u); }
    { const $u = $safeUrl(String($p1 + step), 1); $u === $e3.getAttribute("src") || $e3.setAttribute("src", $u); }
    { const $u = $safeUrl(step > 1 ? "/b.svg" : "/a.svg", 0); $u === $e4.getAttribute("data") || $e4.setAttribute("data", $u); }
    { const $u = $safeUrl(step > 1 ? "/b.png" : "/a.png", 0); $u === $e5.getAttribute("poster") || $e5.setAttribute("poster", $u); }
    $e6.setAttribute("href", $safeUrl(step > 1 ? "/b" : "/a", 0));
  };
  $e0.addEventListener("click", () => {
    (step += 1);
    $flush();
  });
}
