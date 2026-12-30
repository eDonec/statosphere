import { $c, $h, $k, $l, $t, $use, type RenderContext } from "statosphere/render";
import carousel from "./carousel.client.ts";
const $file = "input.tsx";

export function Beep($props: unknown, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  let beeps = 0;
  return (
    $h("<div class=\"beep\"", $c($ctx, "vqka", $file, [], [], $load), "><button data-r=\"vqka0\">", $t(beeps), "</button><ul", $use($ctx, carousel.with({ interval: 500, label: "a & b" }), $file, 200, "8:11", $l("interact", $file, "8:66")), "><li>One</li></ul></div>")
  );
}

function Slides({ interval }: { interval: number }, $ctx: RenderContext) {
  $ctx.used($file);
  return (
    $h("<section class=\"slides\"", $use($ctx, carousel.with({ interval, label: "slides" }), $file, 402, "17:14", $l("visible", $file, "17:80")), "><p>One</p></section>")
  );
}

export default function Page($props: unknown, $ctx: RenderContext) {
  $ctx.used($file);
  return (
    $h("<main><div", $use($ctx, carousel, $file, 590, "26:12"), ">Plain</div>", $k(Slides, { interval: 4000 }), $k(Beep, {}, $l("idle", $file, "28:13"), undefined, undefined, undefined, [$file, 656, 676]), "</main>")
  );
}
