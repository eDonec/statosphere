import { $a, $anchor, $c, $get, $given, $h, $k, $o, $p, $t, $takes, $x, type RenderContext } from "statosphere/render";
import type { Children } from "statosphere";
const $file = "input.tsx";

export const Menu = $x("Menu", "ubptfu");

export function Root({ open, size = "m", onOpenChange, children }: { open: boolean; size?: string; onOpenChange?: (open: boolean) => void; children: Children }, $ctx: RenderContext, $load?: string, $own?: string) {
  $ctx.used($file), $takes({ onOpenChange: onOpenChange }, $file, 213, "Root");
  const label = open ? "Close" : "Open";
  const toggle = () => onOpenChange?.(!open);
  return $anchor("kknh ubptfu", $h($c($ctx, "kknh", $file, [open, size], [215, 491], $load), " data-x=\"ubptfu\"", $own ?? ""), $o([Menu], $h($p($ctx, Menu, { open, size, label, onOpenChange, toggle }, $h($t(children)), $file, "8:11", false, true, "open label"))));
}

export function Trigger($props: unknown, $ctx: RenderContext, $load?: string, $own?: string) {
  $ctx.used($file);
  const menu = $get($ctx, Menu, $file, 602, 612, "12:16", "open size label");
  return (
    $h("<button type=\"button\"", $a("aria-expanded", menu.open), $a("data-size", menu.size), $own === "" ? "" : $c($ctx, "aune", $file, [], [], $load), ">", $t(menu.label), "</button>")
  );
}

export function Counted({ children }: { children: Children }, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  let open = false;
  let count = 1;
  return (
    $o([Menu], $h("<div", $c($ctx, "bowv", $file, [], [], $load), " data-x=\"ubptfu\">", $p($ctx, Menu, { open, size: "s", label: `${count * 2}`, toggle: () => (count += 1) }, $h($t(children)), $file, "25:8", false, true, "open label"), "<button type=\"button\" data-r=\"bowv0\">", $t(count), "</button></div>"))
  );
}

export function Demo($props: unknown, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  let open = false;
  return (
    $h("<section", $c($ctx, "mvoz", $file, [], [], $load), ">", $k(Root, { open: open, onOpenChange: $given, children: $h($k(Trigger, {})) }, undefined, " data-o=\"mvoz0\""), "<output data-r=\"mvoz1\">", $t(String(open)), "</output></section>")
  );
}

export default function Page($props: unknown, $ctx: RenderContext) {
  $ctx.used($file);
  return (
    $h("<main>", $k(Demo, {}), $k(Counted, { children: $h($k(Trigger, {})) }), "</main>")
  );
}
