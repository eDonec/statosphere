import { persist as $persist, reflect as $reflect } from "stato:helper/store";
export const cart = $persist({ lines: [] as Line[] }, () => localStorage, "cart", 2, (old, version) => (version === 1 ? { lines: (old as { ids: string[] }).ids.map((id) => ({ id, quantity: 1 })) } : { lines: [] }));
export const theme = $reflect($persist({ mode: "light", dense: false }, () => localStorage, "theme", 1), {"mode":"data-theme","dense":"data-dense"});

export function $ThemeToggle($root) {
  const [$x0, $y0] = theme.$;
  let $out = 0;
  const $flush = () => {
    $root.ariaPressed = theme.mode === "dark";
    if ($out & 1) {
      $out &= -2;
      $y0.forEach(($f) => $f !== $flush && $f());
    }
  };
  $y0.add($flush);
  $flush();
  $root.addEventListener("click", () => {
    (($out |= 1, $x0.mode = theme.mode === "dark" ? "light" : "dark"));
    $flush();
  });
}

export function $Clear($root) {
  const [$x0, $y0] = cart.$;
  const $flush = () => {
    $y0.forEach(($f) => $f());
  };
  $root.addEventListener("click", () => {
    ($x0.lines = []);
    $flush();
  });
}
