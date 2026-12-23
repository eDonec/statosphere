import { $h, $nl, $t, type RenderContext } from "statosphere/render";
const $file = "input.tsx";
const code = "\nlet a = 1;";

export default function Page($props: unknown, $ctx: RenderContext) {
  $ctx.used($file);
  return (
    $h("<main><pre>", $nl($t(code)), "</pre><pre><code>", $t(code), "</code></pre><pre>Fixed ", $t(code), "</pre><textarea>", $nl($t(code)), "</textarea><p>", $t(code), "</p></main>")
  );
}
