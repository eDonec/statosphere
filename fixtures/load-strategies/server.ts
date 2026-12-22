import { $a, $c, $h, $l, $t, type RenderContext } from "statosphere/render";
const $file = "input.tsx";
export function Toggle({ label }: { label: string }, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  let on = false;
  return $h("<button", $a("aria-pressed", on), $c($ctx, "kfyh", $file, [], [], $load), ">", $t(label), "</button>");
}

export default function Page($props: unknown, $ctx: RenderContext) {
  $ctx.used($file);
  const wide = "(min-width: 40rem)";
  return (
    $h("<main>", $t(Toggle({ label: "Eager" }, $ctx)), $t(Toggle({ label: "Visible" }, $ctx, $l("visible", $file, "11:15"))), $t(Toggle({ label: "Idle" }, $ctx, $l("idle", $file, "12:28"))), $t(Toggle({ label: "Interact" }, $ctx, $l("interact", $file, "13:15"))), $t(Toggle({ label: "Media" }, $ctx, $l({ media: wide }, $file, "14:15"))), "</main>")
  );
}
