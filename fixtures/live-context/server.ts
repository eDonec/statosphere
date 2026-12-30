import { $a, $c, $get, $h, $k, $o, $p, $t, $url, $v, $x, type RenderContext } from "statosphere/render";
import type { Children } from "statosphere";
const $file = "input.tsx";

export const Config = $x("Config", "dpxlti");

export function Configurator({ children }: { children: Children }, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  let size = "m";
  let colour = "black";
  return (
    $o([Config], $h("<form class=\"configurator\"", $c($ctx, "ckyc", $file, [], [], $load), " data-x=\"dpxlti\">", $p($ctx, Config, { size, colour }, $h($t(children)), $file, "10:8"), "<output data-r=\"ckyc0\">", $t(`${size}, ${colour}`), "</output><button type=\"button\" data-r=\"ckyc1\">Reset</button></form>"))
  );
}

export function SizePicker($props: unknown, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  const config = $get($ctx, Config, $file, 591, 603, "20:18", "size");
  return (
    $h("<fieldset", $c($ctx, "rpkj", $file, [], [], $load), ">", $t(["s", "m", "l"].map((size) => (
        $h("<button type=\"button\"", $a("aria-pressed", config.size === size), " data-r=\"rpkj0\"", $v($ctx, "s", $file, [size], [730]), ">", $t(size), "</button>")
      ))), "</fieldset>")
  );
}

export function Preview({ alt }: { alt: string }, $ctx: RenderContext, $load?: string, $own?: string) {
  $ctx.used($file);
  const config = $get($ctx, Config, $file, 912, 924, "33:18", "colour");
  return $h("<img", $url("src", `/shirt-${config.colour}.png`, "img"), $a("alt", alt), $own === "" ? "" : $c($ctx, "fgua", $file, [], [], $load), ">");
}

export default function Page($props: unknown, $ctx: RenderContext) {
  $ctx.used($file);
  return (
    $h("<main>", $k(Configurator, { children: $h($k(SizePicker, {}), $k(Preview, { alt: "Shirt" })) }), "</main>")
  );
}
