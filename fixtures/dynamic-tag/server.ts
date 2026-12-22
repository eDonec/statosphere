import { $a, $c, $e, $h, $n, $t, type RenderContext } from "statosphere/render";
const $file = "input.tsx";
function Heading({ isH1, id, children }: { isH1: boolean; id: string; children?: unknown }, $ctx: RenderContext) {
  $ctx.used($file);
  const Level = isH1 ? "h1" : "h2";
  return (
    $h($e($n(Level, ["h1", "h2"], $ctx, $file, "4:6"), $a("id", id), " class=\"heading\">", $t(children), " <small>#</small>"))
  );
}

function List({ as: Kind = "ul", items }: { as?: "ul" | "ol"; items: string[] }, $ctx: RenderContext) {
  $ctx.used($file);
  return $h($e($n(Kind, ["ol", "ul"], $ctx, $file, "11:11"), ">", $t(items.map((item) => $h("<li>", $t(item), "</li>")))));
}

function Rule({ tags }: { tags: { line: "hr" } }, $ctx: RenderContext) {
  $ctx.used($file);
  return $h("<", $n(tags.line, ["hr"], $ctx, $file, "15:11"), " class=\"rule\">");
}

async function Late({ as: Tag, text }: { as: "p" | "div"; text: Promise<string> }, $ctx: RenderContext) {
  $ctx.used($file);
  return $h($e($n(Tag, ["div", "p"], $ctx, $file, "19:11"), " title=\"late\">", $t(await text)));
}

export function Panel({ as: Box = "section" }: { as?: "section" | "div" }, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  let open = false;
  const Action: "button" | "summary" = "button";

  return (
    $h($e($n(Box, ["div", "section"], $ctx, $file, "27:6"), " class=\"panel\"", $c($ctx, "rtlw", $file, [], [], $load), ">", $e($n(Action, ["button"], $ctx, $file, "28:8"), " type=\"button\"", $a("aria-expanded", open), " data-r=\"rtlw0\">Toggle"), "<p", $a("hidden", !open), " data-r=\"rtlw1\">Details</p>"))
  );
}

export default function Page($props: unknown, $ctx: RenderContext) {
  $ctx.used($file);
  return (
    $h("<main>", $t(Heading({ isH1: true, id: "top", children: $h("Top") }, $ctx)), $t(Heading({ isH1: false, id: "next", children: $h("Next") }, $ctx)), $t(List({ items: ["a", "b"] }, $ctx)), $t(List({ as: "ol", items: ["c"] }, $ctx)), $t(Rule({ tags: { line: "hr" } }, $ctx)), $t(Late({ as: "p", text: Promise.resolve("later") }, $ctx)), $t(Panel({}, $ctx)), "</main>")
  );
}
