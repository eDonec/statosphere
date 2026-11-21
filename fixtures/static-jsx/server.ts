import { $h, $t, type RenderContext } from "statosphere/render";
const $file = "input.tsx";
function Card({ title, children }: { title: string; children?: unknown }, $ctx: RenderContext) {
  $ctx.used($file);
  return (
    $h("<section class=\"card\"><h2>", $t(title), "</h2>", $t(children), "</section>")
  );
}

const Badge = ({ text }: { text: string }, $ctx: RenderContext) => ($ctx.used($file), $h("<span class=\"badge\">", $t(text), "</span>"));

function Rule($props: unknown, $ctx: RenderContext) {
  $ctx.used($file);
  return $h("<hr>");
}

export default function Page($props: unknown, $ctx: RenderContext) {
  $ctx.used($file);
  const items = ["one", "two", "three"];
  return (
    $h("<main><h1>Fish &amp; chips</h1><p>Text on two lines, ", $t("<escaped> & \"quoted\""), " and ", $t(42), ".</p>", $t(Card({ title: "Nested", children: $h($t(Badge({ text: "new" }, $ctx)), "<p>Inside the card</p>") }, $ctx)), $t(Rule({}, $ctx)), "<p>", $t(true), $t(false), $t(null), $t(undefined), "Nothing before this.</p><ul>", $t(items.map((item) => $h("<li>", $t(item), "</li>"))), "</ul><p><br><input type=\"text\" value=\"kept\"><img alt=\"\"></p><span>In a fragment</span>", $t([$h("<b>first</b>"), " and ", $h("<i>second</i>")]), "</main>")
  );
}
