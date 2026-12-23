import { safeUrl as $safeUrl } from "stato:helper/safe-url";
export function $Bindings($root) {
  let n = 0;
  const $one = ($n) => $root.querySelector("[data-r=faht" + $n + "]");
  const $e0 = $one(0);
  const $e1 = $one(1);
  const $e2 = $one(2);
  const $e3 = $one(3);
  const $e4 = $one(4);
  const $e5 = $one(5);
  const $e6 = $one(6);
  const $e7 = $one(7);
  const $e8 = $one(8);
  const $e9 = $one(9);
  const $e10 = $one(10);
  const $e11 = $one(11);
  const $e12 = $one(12);
  const $e13 = $one(13);
  const $e14 = $one(14);
  const $e15 = $one(15);
  const $e16 = $one(16);
  const $e17 = $one(17);
  const $e18 = $one(18);
  const $e19 = $one(19);
  const $e20 = $one(20);
  const $flush = () => {
    $root.setAttribute("data-n", n);
    $e0.hidden = n > 0;
    $e1.disabled = n > 1;
    $e2.tabIndex = n > 0 ? 0 : -1;
    $e3.ariaPressed = n > 0;
    $e4.ariaLabel = (n > 0 ? "on" : undefined) ?? null;
    $e5.toggleAttribute("open", n > 0);
    $e6.toggleAttribute("hidden", !!(n > 0 || null));
    $e7.className = n > 0 ? "on" : "off";
    $e8.setAttribute("class", n > 0 ? "on" : "off");
    $e9.className = ["tab", n > 0 && "on", n > 1 ? "two" : "one"].filter(Boolean).join(" ");
    $e10.className = [(n > 0) && "on"].filter(Boolean).join(" ");
    $e11.style.cssText = n > 0 ? "color: red" : "";
    $e12.style.setProperty("--n", n);
    (n > 0 ? "red" : undefined) == null || (n > 0 ? "red" : undefined) === false ? $e12.style.removeProperty("color") : $e12.style.setProperty("color", n > 0 ? "red" : undefined);
    $e13.toggleAttribute("data-on", n > 0);
    $e14.setAttribute("data-count", n);
    (n > 0 ? "y" : null) == null || (n > 0 ? "y" : null) === false ? $e15.removeAttribute("data-maybe") : $e15.setAttribute("data-maybe", (n > 0 ? "y" : null) === true ? "" : n > 0 ? "y" : null);
    $e16.setAttribute("title", n > 0 ? "a" : "b");
    $e17.textContent = n;
    $e18.setAttribute("href", $safeUrl(n > 0 ? "/on/" : "/off/", 0));
    $e19.setAttribute("src", $safeUrl(n > 0 ? "/on.png" : "/off.png", 1));
    { const $u = n > 0 ? "/on/" : null; ($u ?? false) === false ? $e20.removeAttribute("href") : $e20.setAttribute("href", $safeUrl($u === true ? "" : `${$u}`, 0)); }
  };
  $root.addEventListener("click", () => {
    (n += 1);
    $flush();
  });
}
