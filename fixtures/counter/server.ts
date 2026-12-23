import { $c, $h, $k, $t, type RenderContext } from "statosphere/render";
const $file = "input.tsx";
export function Counter({ start = 0, step = 1 }: { start?: number; step?: number }, $ctx: RenderContext, $load?: string, $own?: string) {
  $ctx.used($file);
  let count = start;

  return (
    $h("<div class=\"counter\"", $own === "" ? "" : $c($ctx, "vdir", $file, [count, step], [107, 214], $load), "><button aria-label=\"Decrease\"", $own === "" ? "" : " data-r=\"vdir0\"", ">-</button><output", $own === "" ? "" : " data-r=\"vdir1\"", ">", $t(count), "</output><button aria-label=\"Increase\"", $own === "" ? "" : " data-r=\"vdir2\"", ">+</button></div>")
  );
}

export default function Page($props: unknown, $ctx: RenderContext) {
  $ctx.used($file);
  return $h($k(Counter, { start: 5 }));
}
