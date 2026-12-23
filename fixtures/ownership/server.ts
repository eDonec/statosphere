import { $a, $c, $h, $k, $t, $v, type RenderContext } from "statosphere/render";
import type { Children } from "statosphere";
const $file = "input.tsx";

function Label({ text }: { text: string }, $ctx: RenderContext) {
  $ctx.used($file);
  return $h("<i>", $t(text), "</i>");
}

export function Panel({ title, children }: { title: string; children?: Children }, $ctx: RenderContext, $load?: string, $own?: string) {
  $ctx.used($file);
  let open = true;

  return (
    $h("<section class=\"panel\"", $own === "" ? "" : $c($ctx, "rtlw", $file, [], [], $load), "><button", $a("aria-expanded", open), $own === "" ? "" : " data-r=\"rtlw0\"", ">", $t(title), "</button><div", $a("hidden", !open), $own === "" ? "" : " data-r=\"rtlw1\"", ">", $t(children), "</div></section>")
  );
}

export function Badge($props: unknown, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  let n = 0;

  return (
    $h("<p class=\"badge\"", $c($ctx, "wgdd", $file, [], [], $load), ">", $k(Label, { text: "clicks" }), "<button data-r=\"wgdd0\">", $t(n), "</button></p>")
  );
}

export function Tally($props: unknown, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  let count = 0;

  return (
    $h("<div class=\"tally\"", $c($ctx, "jwke", $file, [], [], $load), ">", $k(Panel, { title: "Tally", children: $h("<button data-r=\"jwke0\">Add</button><button data-r=\"jwke1\">Reset</button><output data-r=\"jwke2\">", $t(count), "</output>") }), "</div>")
  );
}

export function Menu({ items, children }: { items: string[]; children?: Children }, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  let last = "none";

  return (
    $h("<div class=\"menu\"", $c($ctx, "ubpt", $file, [], [], $load), "><ul>", $t(items.map((item, i) => (
          $h("<li data-r=\"ubpt0\"", $v($ctx, "s", $file, [item], [1130]), ">", $t(item), $t(i === 0 && children), "</li>")
        ))), "</ul><output data-r=\"ubpt1\">", $t(last), "</output></div>")
  );
}

export function Tree({ label, children }: { label: string; children?: Children }, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  let hits = 0;

  return (
    $h("<div class=\"tree\"", $c($ctx, "cdkn", $file, [], [], $load), "><section data-r=\"cdkn0\">", $t(label), $t(children), "</section><output data-r=\"cdkn1\">", $t(hits), "</output><button data-r=\"cdkn2\">Clear</button></div>")
  );
}

export default function Page($props: unknown, $ctx: RenderContext) {
  $ctx.used($file);
  return (
    $h("<main>", $k(Panel, { title: "Outer", children: $h($k(Panel, { title: "Inner", children: $h("Inner text") })) }), $k(Badge, {}), $k(Tally, {}), $k(Menu, { items: ["a", "b"], children: $h($k(Menu, { items: ["c"] })) }), $k(Tree, { label: "outer", children: $h($k(Tree, { label: "inner" })) }), "</main>")
  );
}
