import { $c, $h, $k, $t, type RenderContext } from "statosphere/render";
const $file = "input.tsx";
export function Ending($props: unknown, $ctx: RenderContext, $load?: string, $own?: string) {
  $ctx.used($file);
  let status = "idle";

  return (
    $h("<div class=\"ending\"", $own === "" ? "" : $c($ctx, "wldj", $file, [], [], $load), "><button", $own === "" ? "" : " data-r=\"wldj0\"", ">Return</button><button", $own === "" ? "" : " data-r=\"wldj1\"", ">Throw</button><output", $own === "" ? "" : " data-r=\"wldj2\"", ">", $t(status), "</output></div>")
  );
}

export default function Page($props: unknown, $ctx: RenderContext) {
  $ctx.used($file);
  return $h($k(Ending, {}));
}
