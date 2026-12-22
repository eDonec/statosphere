import { $a, $c, $h, $t, $v, type RenderContext } from "statosphere/render";
import type { Children } from "statosphere";
const $file = "input.tsx";

function Card({ children }: { children?: Children }, $ctx: RenderContext) {
  $ctx.used($file);
  return $h("<div class=\"card\">", $t(children), "</div>");
}

export function Clicks({ who }: { who: string }, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  let count = 0;

  return (
    $h("<div class=\"clicks\"", $c($ctx, "oqol", $file, [], [], $load), "><output data-r=\"oqol0\">", $t(count), "</output><p>Clicked <span data-r=\"oqol1\">", $t(count), "</span> times by ", $t(who), ".</p>", $t(Card({ children: $h("<span data-r=\"oqol2\">", $t(count), "</span>") }, $ctx)), "<button data-r=\"oqol3\">+</button></div>")
  );
}

export function Picks({ items }: { items: { id: string }[] }, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  let sel = 0;

  return (
    $h("<ul", $c($ctx, "zoql", $file, [], [], $load), ">", $t(items.map((item, i) => (
        $h("<li><button data-r=\"zoql0\"", $a("data-i", i), ">pick</button> Row <span data-r=\"zoql1\"", $a("data-i", i), ">", $t(sel === i ? "on" : "off"), "</span> of ", $t(item.id), ": <span data-r=\"zoql2\"", $v($ctx, "n", $file, [item?.id?.length ?? null], [701]), ">", $t(sel + item.id.length), "</span></li>")
      ))), "</ul>")
  );
}

export default function Page($props: unknown, $ctx: RenderContext) {
  $ctx.used($file);
  return (
    $h("<main>", $t(Clicks({ who: "you" }, $ctx)), $t(Picks({ items: [{ id: "a" }, { id: "bc" }] }, $ctx)), "</main>")
  );
}
