import { $c, $h, $t, type RenderContext } from "statosphere/render";
const $file = "input.tsx";
export function Ending($props: unknown, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  let status = "idle";

  return (
    $h("<div class=\"ending\"", $c($ctx, "wldj", $file, [], [], $load), "><button data-r=\"wldj0\">Return</button><button data-r=\"wldj1\">Throw</button><output data-r=\"wldj2\">", $t(status), "</output></div>")
  );
}

export default function Page($props: unknown, $ctx: RenderContext) {
  $ctx.used($file);
  return $h($t(Ending({}, $ctx)));
}
