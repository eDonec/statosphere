export function $Bindings($root) {
  let n = 0;
  const $e0 = $root.querySelector("[data-r=faht0]");
  const $e1 = $root.querySelector("[data-r=faht1]");
  const $e2 = $root.querySelector("[data-r=faht2]");
  const $e3 = $root.querySelector("[data-r=faht3]");
  const $e4 = $root.querySelector("[data-r=faht4]");
  const $e5 = $root.querySelector("[data-r=faht5]");
  const $e6 = $root.querySelector("[data-r=faht6]");
  const $e7 = $root.querySelector("[data-r=faht7]");
  const $e8 = $root.querySelector("[data-r=faht8]");
  const $e9 = $root.querySelector("[data-r=faht9]");
  const $e10 = $root.querySelector("[data-r=faht10]");
  const $e11 = $root.querySelector("[data-r=faht11]");
  const $e12 = $root.querySelector("[data-r=faht12]");
  const $e13 = $root.querySelector("[data-r=faht13]");
  const $e14 = $root.querySelector("[data-r=faht14]");
  const $e15 = $root.querySelector("[data-r=faht15]");
  const $e16 = $root.querySelector("[data-r=faht16]");
  const $e17 = $root.querySelector("[data-r=faht17]");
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
  };
  $root.addEventListener("click", () => {
    (n += 1);
    $flush();
  });
}
