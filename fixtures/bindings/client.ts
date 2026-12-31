import { safeUrl as $safeUrl } from "stato:helper/safe-url";
export function $Bindings($root) {
  let n = 0;
  const $text = ($el, $value) => {
    ($el.childNodes[1] || $el.querySelector("br") ? $el : $el.lastChild || $el).textContent = $value;
  };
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
  const $e21 = $one(21);
  const $e22 = $one(22);
  const $e23 = $one(23);
  const $e24 = $one(24);
  const $e25 = $one(25);
  const $flush = () => {
    $root.setAttribute("data-n", n);
    $e0.hidden = n > 0;
    $e1.disabled = n > 1;
    $e2.tabIndex = n > 0 ? 0 : -1;
    $e3.ariaPressed = n > 0;
    $e4.ariaLabel = (n > 0 ? "on" : undefined) ?? null;
    $e5.toggleAttribute("open", !!(n > 0));
    $e6.hidden = n > 0 || null;
    $e7.className = n > 0 ? "on" : "off";
    { const $u = n > 0 ? "on" : undefined; ($u ?? false) === false ? $e8.removeAttribute("class") : $e8.className = $u === true ? "" : $u; }
    $e9.setAttribute("class", n > 0 ? "on" : "off");
    { const $u = n > 0 && "on"; ($u ?? false) === false ? $e10.removeAttribute("class") : $e10.setAttribute("class", $u === true ? "" : $u); }
    $e11.className = ["tab", n > 0 && "on", n > 1 ? "two" : "one"].filter(Boolean).join(" ");
    $e12.className = [(n > 0) && "on"].filter(Boolean).join(" ");
    $e13.style.cssText = n > 0 ? "color: red" : "";
    { const $u = n > 0 ? "color: red" : undefined; ($u ?? false) === false ? $e14.removeAttribute("style") : $e14.style.cssText = $u; }
    $e15.hidden = n > 0 && "until-found";
    $e16.style.setProperty("--n", n);
    { const $u = n > 0 ? "red" : undefined; ($u ?? false) === false ? $e16.style.removeProperty("color") : $e16.style.setProperty("color", $u); }
    $e17.toggleAttribute("data-on", !!(n > 0));
    $e18.setAttribute("data-count", n);
    { const $u = n > 0 ? "y" : null; ($u ?? false) === false ? $e19.removeAttribute("data-maybe") : $e19.setAttribute("data-maybe", $u === true ? "" : $u); }
    $e20.setAttribute("title", n > 0 ? "a" : "b");
    $text($e21, n);
    $text($e22, n);
    $e23.setAttribute("href", $safeUrl(n > 0 ? "/on/" : "/off/", 0));
    { const $u = $safeUrl(n > 0 ? "/on.png" : "/off.png", 1); $u === $e24.getAttribute("src") || $e24.setAttribute("src", $u); }
    { const $u = n > 0 ? "/on/" : null; ($u ?? false) === false ? $e25.removeAttribute("href") : $e25.setAttribute("href", $safeUrl($u === true ? "" : `${$u}`, 0)); }
  };
  $root.addEventListener("click", () => {
    (n += 1);
    $flush();
  });
}
