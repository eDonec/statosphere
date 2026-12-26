import { $h, $head, $t, type RenderContext } from "statosphere/render";
import { Head, type LayoutProps } from "statosphere";
const $file = "layout.tsx";

export default function Root({ children }: LayoutProps, $ctx: RenderContext) {
  $ctx.used($file);
  return (
    $h("<html lang=\"en\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width, initial-scale=1\"><!--stato-head--><meta name=\"generator\" content=\"statosphere\"></head><body>", $head($ctx, [["title", $h("<title>Site</title>")], ["meta:description", $h("<meta name=\"description\" content=\"The site\">")]]), $t(children), "</body></html>")
  );
}
