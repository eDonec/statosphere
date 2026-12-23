import { $a, $c, $h, $k, $l, $t, type RenderContext } from "statosphere/render";
import type { Live } from "statosphere";
const $file = "input.tsx";

export function Badge({ count, label }: { count: Live<number>; label: string }, $ctx: RenderContext, $load?: string, $own?: string) {
  $ctx.used($file);
  return (
    $h("<span class=\"badge\"", $a("hidden", count === 0), $a("aria-label", label), $own === undefined ? "" : $c($ctx, "wgdd", $file, [], [], $load), $own ?? "", ">", $t(count), "</span>")
  );
}

export default function Page($props: unknown, $ctx: RenderContext) {
  $ctx.used($file);
  return (
    $h("<main>", $k(Badge, { count: 3, label: "New" }), $k(Badge, { count: 0, label: "Old" }, $l("visible", $file, "15:36")), "</main>")
  );
}
