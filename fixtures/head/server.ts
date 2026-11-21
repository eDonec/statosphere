import { $a, $h, $head, $t, $u, type RenderContext } from "statosphere/render";
import { Head as DocumentHead } from "statosphere";
const $file = "input.tsx";

function Summary({ text }: { text: string }, $ctx: RenderContext) {
  $ctx.used($file);
  return (
    $h("<p>", $head($ctx, [["meta:description", $h("<meta name=\"description\"", $a("content", text), ">")], ["link:canonical", $h("<link rel=\"canonical\"", $u("href", "https://example.com/post/", $ctx, $file, 221, "link"), ">")], [null, $h("<link rel=\"icon\"", $u("href", "/favicon.svg", $ctx, $file, 282, "link"), ">")]]), $t(text), "</p>")
  );
}

export default function Page($props: unknown, $ctx: RenderContext) {
  $ctx.used($file);
  return (
    $h("<article>", $head($ctx, [["title", $h("<title>Post</title>")], ["meta:og:title", $h("<meta property=\"og:title\" content=\"Post\">")]]), "<h1>Post</h1>", $t(Summary({ text: "A post about heads." }, $ctx)), "</article>")
  );
}
