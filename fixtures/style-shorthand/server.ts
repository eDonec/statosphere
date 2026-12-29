import { $a, $b, $c, $h, $k, $m, $row, $rows, $t, type RenderContext } from "statosphere/render";
const $file = "input.tsx";
export function Meter({ height }: { height: string }, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  let n = 1;
  const width = `${n * 10}%`;
  const opacity = n > 1 ? 1 : undefined;

  return (
    $h("<button", $c($ctx, "dxjp", $file, [], [], $load), "><b", $a("style", { width, opacity, height }), " data-r=\"dxjp0\">", $t(n), "</b>", $b($ctx, $file, "9:8", -1, [{ marker: "dxjp1", last: 1, name: "i", start: 286, end: 315, html: () => $h("<i", $a("style", { width: null }), " data-r=\"dxjp1\">wide</i>") }]), "</button>")
  );
}

function Swatch({ color, width }: { color: string; width: number }, $ctx: RenderContext) {
  $ctx.used($file);
  return $h("<b", $a("style", { color, width: `${width}px` }), ">", $t(color), "</b>");
}

export function Swatches($props: unknown, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  let colors = ["red", "blue"];

  return (
    $h("<ul", $c($ctx, "xgvm", $file, [], [], $load), ">", $rows($ctx, $file, 620, 779, "xgvm0", colors, (color) => (
        $row(color, $h("<li><i", $a("style", { color }), " data-r=\"xgvm1\">", $t(color), "</i>", $m([" data-r=\"xgvm2\""], $k(Swatch, { color: color, width: 2 })), "</li>"))
      ), $h("<li><i", $a("style", { color: null }), " data-r=\"xgvm1\"> </i>", $m([" data-r=\"xgvm2\""], (($file: string) => ($ctx.used($file), $h("<b", $a("style", {color: null, width: null, }), "> </b>")))("input.tsx")), "</li>"), [], false, "23:8"), "</ul>")
  );
}

export default function Page($props: unknown, $ctx: RenderContext) {
  $ctx.used($file);
  return (
    $h("<main>", $k(Meter, { height: "2px" }), $k(Swatches, {}), "</main>")
  );
}
