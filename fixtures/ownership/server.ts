import { $a, $c, $h, $t, type RenderContext } from "statosphere/render";
import type { Children } from "statosphere";
const $file = "input.tsx";

function Label({ text }: { text: string }, $ctx: RenderContext) {
  $ctx.used($file);
  return $h("<i>", $t(text), "</i>");
}

export function Panel({ title, children }: { title: string; children?: Children }, $ctx: RenderContext) {
  $ctx.used($file);
  let open = true;

  return (
    $h("<section class=\"panel\"", $c($ctx, "rtlw", $file, [], []), "><button", $a("aria-expanded", open), " data-r=\"rtlw0\">", $t(title), "</button><div", $a("hidden", !open), " data-r=\"rtlw1\">", $t(children), "</div></section>")
  );
}

export function Badge($props: unknown, $ctx: RenderContext) {
  $ctx.used($file);
  let n = 0;

  return (
    $h("<p class=\"badge\"", $c($ctx, "wgdd", $file, [], []), ">", $t(Label({ text: "clicks" }, $ctx)), "<button data-r=\"wgdd0\">", $t(n), "</button></p>")
  );
}

export function Tally($props: unknown, $ctx: RenderContext) {
  $ctx.used($file);
  let count = 0;

  return (
    $h("<div class=\"tally\"", $c($ctx, "jwke", $file, [], []), ">", $t(Panel({ title: "Tally", children: $h("<button data-r=\"jwke0\">Add</button><button data-r=\"jwke1\">Reset</button><output data-r=\"jwke2\">", $t(count), "</output>") }, $ctx)), "</div>")
  );
}

export default function Page($props: unknown, $ctx: RenderContext) {
  $ctx.used($file);
  return (
    $h("<main>", $t(Panel({ title: "Outer", children: $h($t(Panel({ title: "Inner", children: $h("Inner text") }, $ctx))) }, $ctx)), $t(Badge({}, $ctx)), $t(Tally({}, $ctx)), "</main>")
  );
}
