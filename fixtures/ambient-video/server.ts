import { $a, $c, $h, $t, $u, type RenderContext } from "statosphere/render";
const $file = "input.tsx";
type Props = { src: string; poster: string; label: string };

export function AmbientVideo({ src, poster, label }: Props, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  let inView = false;
  let paused = false;
  const video = undefined;

  

  

  return (
    $h("<figure", $c($ctx, "oxms", $file, [], [], $load), "><video", $u("src", src, $ctx, $file, 535, "video"), $u("poster", poster, $ctx, $file, 545, "video"), " muted loop playsinline data-r=\"oxms0\"></video><button", $a("aria-label", label), $a("aria-pressed", paused), " data-r=\"oxms1\"></button></figure>")
  );
}

export default function Page($props: unknown, $ctx: RenderContext) {
  $ctx.used($file);
  return $h($t(AmbientVideo({ src: "/clip.webm", poster: "/clip.jpg", label: "Pause" }, $ctx)));
}
