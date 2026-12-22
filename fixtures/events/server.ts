import { $a, $c, $h, $t, $u, $v, type RenderContext } from "statosphere/render";
import { report } from "./report.ts";
const $file = "input.tsx";

export function Picture({ src }: { src: string }, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  let status = "waiting";

  function failed(e: Event) {
    report(`${e.type} ${e.target === e.currentTarget}`);
    status = "broken";
  }

  

  return (
    $h("<figure class=\"picture\"", $c($ctx, "huud", $file, [], [], $load), "><img", $u("src", src, $ctx, $file, 349, "img"), " alt=\"\" title=\"photo\" data-r=\"huud0\"><output data-r=\"huud1\">", $t(status), "</output></figure>")
  );
}

export function Thumbs({ names }: { names: string[] }, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  let ready = 0;

  return (
    $h("<div class=\"thumbs\"", $c($ctx, "fuwg", $file, [], [], $load), ">", $t(names.map((name, i) => $h("<img", $u("src", `/${name}.png`, $ctx, $file, 725, "img"), " alt=\"\" data-r=\"fuwg0\"", $a("data-i", i), $v($ctx, "s", $file, [name], [779]), ">"))), "<output data-r=\"fuwg1\">", $t(ready), "</output></div>")
  );
}

export function Clip($props: unknown, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  let length = 0;
  const playable = () => report("playable");

  return (
    $h("<div class=\"clip\"", $c($ctx, "htuo", $file, [], [], $load), "><video data-r=\"htuo0\"></video><output data-r=\"htuo1\">", $t(length), "</output></div>")
  );
}

export function Zoom($props: unknown, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  let scale = 1;

  return (
    $h("<div class=\"zoom\"", $c($ctx, "cdcj", $file, [], [], $load), "><p data-r=\"cdcj0\">", $t(scale), "</p><button data-r=\"cdcj1\">One</button><button data-r=\"cdcj2\">Two</button></div>")
  );
}

export function Pads($props: unknown, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  let last = "none";

  function hold(e: TouchEvent) {
    e.preventDefault();
    last = "hold";
  }

  return (
    $h("<div class=\"pads\"", $c($ctx, "uyes", $file, [], [], $load), "><button data-r=\"uyes0\">Held</button><button data-r=\"uyes1\">Free</button><button data-r=\"uyes2\">Hold</button><button data-r=\"uyes3\">Move</button><button data-r=\"uyes4\">Scroll</button><output data-r=\"uyes5\">", $t(last), "</output></div>")
  );
}

export default function Page($props: unknown, $ctx: RenderContext) {
  $ctx.used($file);
  return (
    $h("<main>", $t(Picture({ src: "/photo.png" }, $ctx)), $t(Thumbs({ names: ["a", "b"] }, $ctx)), $t(Clip({}, $ctx)), $t(Zoom({}, $ctx)), $t(Pads({}, $ctx)), "</main>")
  );
}
