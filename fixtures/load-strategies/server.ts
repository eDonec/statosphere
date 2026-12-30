import { $a, $c, $h, $k, $l, $t, type RenderContext } from "statosphere/render";
const $file = "input.tsx";
export function Toggle({ label }: { label: string }, $ctx: RenderContext, $load?: string, $own?: string) {
  $ctx.used($file);
  let on = false;
  return $h("<button", $a("aria-pressed", on), $own === "" ? "" : $c($ctx, "kfyh", $file, [], [], $load), ">", $t(label), "</button>");
}

export default function Page($props: unknown, $ctx: RenderContext) {
  $ctx.used($file);
  const wide = "(min-width: 40rem)";
  return (
    $h("<main>", $k(Toggle, { label: "Eager" }), $k(Toggle, { label: "Visible" }, $l("visible", $file, "11:15"), undefined, undefined, undefined, [$file, 293, 334]), $k(Toggle, { label: "Idle" }, $l("idle", $file, "12:28"), undefined, undefined, undefined, [$file, 341, 376]), $k(Toggle, { label: "Interact" }, $l("interact", $file, "13:15"), undefined, undefined, undefined, [$file, 383, 428]), $k(Toggle, { label: "Media" }, $l({ media: wide }, $file, "14:15"), undefined, undefined, undefined, [$file, 435, 482]), "</main>")
  );
}
