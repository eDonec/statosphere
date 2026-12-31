import { $a, $c, $given, $h, $k, $l, $q, $t, $takes, type RenderContext } from "statosphere/render";
import type { Children } from "statosphere";
const $file = "input.tsx";

function Panel({ open, label, onToggle, children }: { open: boolean; label: string; onToggle: () => void; children: Children }, $ctx: RenderContext, $load?: string, $own?: string) {
  $ctx.used($file), $takes({ onToggle: onToggle }, $file, 61, "Panel");
  let hits = 0;
  return (
    $h("<section class=\"panel\"", $a("aria-expanded", open), $c($ctx, "rtlw", $file, [], [], $load), $own ?? "", "><button data-r=\"rtlw0\">", $t(label), "</button><output data-r=\"rtlw1\">", $t(hits), "</output>", $t(children), "</section>")
  );
}

function Plain({ label }: { label: string }, $ctx: RenderContext) {
  $ctx.used($file);
  return $h("<p>", $t(label), "</p>");
}

export function Drawer({ start, label }: { start: boolean; label: string }, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  let open = start;
  return (
    $h($k(Panel, { open: open, label: label, onToggle: $given, children: $h("<em", $a("hidden", !open), " data-r=\"daay0\">Inside</em>") }, $load, $q($ctx, "daay", $file, [open], [577], $load)))
  );
}

export function Watched({ label }: { label: string }, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  
  return $h($k(Plain, { label: label }, $load, $q($ctx, "jbcb", $file, [label], [847], $load)));
}

export default function Page($props: unknown, $ctx: RenderContext) {
  $ctx.used($file);
  return (
    $h("<main>", $k(Drawer, { start: false, label: "More" }, $l("visible", $file, "37:42"), undefined, undefined, undefined, [$file, 960, 1012]), $k(Watched, { label: "Plain" }), "</main>")
  );
}
