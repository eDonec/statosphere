import { $c, $h, $t, type RenderContext } from "statosphere/render";
import type { Children } from "statosphere";
const $file = "input.tsx";

function Card({ children }: { children?: Children }, $ctx: RenderContext) {
  $ctx.used($file);
  return $h("<div class=\"card\">", $t(children), "</div>");
}

export function Clicks({ who }: { who: string }, $ctx: RenderContext) {
  $ctx.used($file);
  let count = 0;

  return (
    $h("<div class=\"clicks\"", $c($ctx, "oqol", $file, [], []), "><output data-r=\"oqol0\">", $t(count), "</output><p>Clicked <span data-r=\"oqol1\">", $t(count), "</span> times by ", $t(who), ".</p>", $t(Card({ children: $h("<span data-r=\"oqol2\">", $t(count), "</span>") }, $ctx)), "<button data-r=\"oqol3\">+</button></div>")
  );
}

export default function Page($props: unknown, $ctx: RenderContext) {
  $ctx.used($file);
  return $h($t(Clicks({ who: "you" }, $ctx)));
}
