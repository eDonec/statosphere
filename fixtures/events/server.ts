import { $a, $c, $h, $k, $reads, $t, $u, $v, type RenderContext } from "statosphere/render";
import { report } from "./report.ts";
const $file = "input.tsx";

export function Picture({ src }: { src: string }, $ctx: RenderContext, $load?: string, $own?: string) {
  $ctx.used($file);
  let status = "waiting";

  function failed(e: Event) {
    report(`${e.type} ${e.target === e.currentTarget}`);
    status = "broken";
  }

  

  return (
    $h("<figure class=\"picture\"", $own === "" ? "" : $c($ctx, "huud", $file, [], [], $load), "><img", $u("src", src, $ctx, $file, 349, "img"), " alt=\"\" title=\"photo\"", $own === "" ? "" : " data-r=\"huud0\"", "><output", $own === "" ? "" : " data-r=\"huud1\"", ">", $t(status), "</output></figure>")
  );
}

export function Thumbs({ names }: { names: string[] }, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  let ready = 0;

  return (
    $h("<div class=\"thumbs\"", $c($ctx, "fuwg", $file, [], [], $load), ">", $t(names.map((name, i) => $h("<img", $u("src", `/${name}.png`, $ctx, $file, 725, "img"), " alt=\"\" data-r=\"fuwg0\"", $a("data-i", i), $v($ctx, "s", $file, [name], [779]), ">"))), "<output data-r=\"fuwg1\">", $t(ready), "</output></div>")
  );
}

export function Clip($props: unknown, $ctx: RenderContext, $load?: string, $own?: string) {
  $ctx.used($file);
  let length = 0;
  const playable = () => report("playable");

  return (
    $h("<div class=\"clip\"", $own === "" ? "" : $c($ctx, "htuo", $file, [], [], $load), "><video", $own === "" ? "" : " data-r=\"htuo0\"", "></video><output", $own === "" ? "" : " data-r=\"htuo1\"", ">", $t(length), "</output></div>")
  );
}

export function Zoom($props: unknown, $ctx: RenderContext, $load?: string, $own?: string) {
  $ctx.used($file);
  let scale = 1;

  return (
    $h("<div class=\"zoom\"", $own === "" ? "" : $c($ctx, "cdcj", $file, [], [], $load), "><p", $own === "" ? "" : " data-r=\"cdcj0\"", ">", $t(scale), "</p><button", $own === "" ? "" : " data-r=\"cdcj1\"", ">One</button><button", $own === "" ? "" : " data-r=\"cdcj2\"", ">Two</button></div>")
  );
}

export function Pads($props: unknown, $ctx: RenderContext, $load?: string, $own?: string) {
  $ctx.used($file);
  let last = "none";

  function hold(e: TouchEvent) {
    e.preventDefault();
    last = "hold";
  }

  return (
    $h("<div class=\"pads\"", $own === "" ? "" : $c($ctx, "uyes", $file, [], [], $load), "><button", $own === "" ? "" : " data-r=\"uyes0\"", ">Held</button><button", $own === "" ? "" : " data-r=\"uyes1\"", ">Free</button><button", $own === "" ? "" : " data-r=\"uyes2\"", ">Hold</button><button", $own === "" ? "" : " data-r=\"uyes3\"", ">Move</button><button", $own === "" ? "" : " data-r=\"uyes4\"", ">Scroll</button><output", $own === "" ? "" : " data-r=\"uyes5\"", ">", $t(last), "</output></div>")
  );
}

export default function Page($props: unknown, $ctx: RenderContext) {
  $ctx.used($file);
  return (
    $h("<main>", $k(Picture, { src: "/photo.png" }), $k(Thumbs, { names: ["a", "b"] }), $k(Clip, {}), $k(Zoom, {}), $k(Pads, {}), "</main>")
  );
}

$reads($file, () => ({ report }));