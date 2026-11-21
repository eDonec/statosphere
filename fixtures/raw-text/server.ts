import { $h, $r, $t, type RenderContext } from "statosphere/render";
const $file = "input.tsx";
const data = { name: "Fish & Chips", note: "</p> is fine here" };

export default function Page($props: unknown, $ctx: RenderContext) {
  $ctx.used($file);
  return (
    $h("<main><style>", $r($ctx, "style", $file, 135, 162, "main > p { color: red }"), "</style><script type=\"application/ld+json\">", $r($ctx, "script", $file, 212, 234, JSON.stringify(data)), "</script><script>", $r($ctx, "script", $file, 258, 279, "console.log(1 < 2)"), "</script><p>", $t("a > b & c"), "</p></main>")
  );
}
