import { $a, $anchor, $c, $get, $h, $k, $o, $p, $t, $x, type RenderContext } from "statosphere/render";
import type { Children } from "statosphere";
const $file = "input.tsx";

const Menu = $x("Menu", "ubptfu");

export function Root({ children }: { children: Children }, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  let open = false;
  
  return $anchor("kknh ubptfu", $h($c($ctx, "kknh", $file, [], [], $load), " data-x=\"ubptfu\""), $o([Menu], $h($p($ctx, Menu, { open }, $h($t(children)), $file, "15:11"))));
}

export function Trigger({ label }: { label: string }, $ctx: RenderContext, $load?: string, $own?: string) {
  $ctx.used($file);
  const menu = $get($ctx, Menu, $file, 590, 600, "19:16", "open");
  return $h("<button type=\"button\"", $a("aria-expanded", menu.open), $own === "" ? "" : $c($ctx, "aune", $file, [], [], $load), ">", $t(label), "</button>");
}

export function Panel({ children }: { children: Children }, $ctx: RenderContext, $load?: string, $own?: string) {
  $ctx.used($file);
  const menu = $get($ctx, Menu, $file, 803, 813, "24:16", "open");
  return $h("<div", $a("hidden", !menu.open), $own === "" ? "" : $c($ctx, "rtlw", $file, [], [], $load), ">", $t(children), "</div>");
}

export function Named({ name, children }: { name: string; children: Children }, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  
  return $anchor("hwbc", $h($c($ctx, "hwbc", $file, [name], [997], $load)), $h($k(Root, { children: children })));
}

export function Toolbar($props: unknown, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  let open = false;
  let count = 0;
  return (
    $anchor("gplk ubptfu", $h($c($ctx, "gplk", $file, [], [], $load), " data-x=\"ubptfu\""), $o([Menu], $h($p($ctx, Menu, { open }, $h($k(Trigger, { label: "Tools" }), "<button type=\"button\" data-r=\"gplk0\">", $t(count), "</button><button type=\"button\" data-r=\"gplk1\">Close</button>"), $file, "39:6"))))
  );
}

export default function Page($props: unknown, $ctx: RenderContext) {
  $ctx.used($file);
  return (
    $h("<main>", $k(Root, { children: $h($k(Trigger, { label: "Outer" }), "text", $k(Panel, { children: $h($k(Root, { children: $h($k(Trigger, { label: "Inner" }), $k(Panel, { children: "Inner panel" })) }), $k(Trigger, { label: "Outer again" })) })) }), $k(Named, { name: "Named", children: $h($k(Trigger, { label: "Named" })) }), $k(Toolbar, {}), "</main>")
  );
}
