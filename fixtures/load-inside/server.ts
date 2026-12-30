import { $a, $c, $h, $k, $l, $t, $use, type RenderContext } from "statosphere/render";
import mark from "./mark.client.ts";
const $file = "input.tsx";

function Toggle({ label }: { label: string }, $ctx: RenderContext, $load?: string, $own?: string) {
  $ctx.used($file);
  let on = false;
  return $h("<button", $a("aria-pressed", on), $own === "" ? "" : $c($ctx, "kfyh", $file, [], [], $load), ">", $t(label), "</button>");
}

function Panel($props: unknown, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  let open = false;
  return (
    $h("<section", $a("aria-expanded", open), $c($ctx, "rtlw", $file, [], [], $load), ">", $k(Toggle, { label: "Waits" }), $k(Toggle, { label: "Touched" }, $l("interact", $file, "13:31"), undefined, undefined, undefined, [$file, 359, 401]), $k(Toggle, { label: "At once" }, $l("eager", $file, "14:31"), undefined, undefined, undefined, [$file, 408, 447]), "<i", $use($ctx, mark, $file, 457, "15:10"), ">waits</i><b", $use($ctx, mark, $file, 487, "16:10", $l("eager", $file, "16:21")), ">at once</b></section>")
  );
}

export default function Page($props: unknown, $ctx: RenderContext) {
  $ctx.used($file);
  return $h("<main>", $k(Panel, {}, $l("visible", $file, "22:23"), undefined, undefined, undefined, [$file, 594, 618]), "</main>");
}
