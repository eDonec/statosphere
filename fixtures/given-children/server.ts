import { $c, $h, $k, $nl, $t, type RenderContext } from "statosphere/render";
import type { Children } from "statosphere";
const $file = "input.tsx";

function Kind({ children }: { children?: Children }, $ctx: RenderContext) {
  $ctx.used($file);
  return $h("<i>", $t(Array.isArray(children) ? "array" : children === null ? "null" : typeof children), "</i>");
}

function Lines({ children }: { children?: Children }, $ctx: RenderContext) {
  $ctx.used($file);
  return $h("<pre>", $nl($t(typeof children === "string" ? children.split("\n").map((line) => $h("<span>", $t(line), "</span>")) : children)), "</pre>");
}

function Value({ children }: { children?: (value: number) => string }, $ctx: RenderContext) {
  $ctx.used($file);
  return $h("<p>", $t(children ? children(5) : "5"), "</p>");
}

function List({ items, children }: { items: readonly string[]; children: (item: string) => JSX.Element }, $ctx: RenderContext) {
  $ctx.used($file);
  return $h("<ul>", $t(items.map(children)), "</ul>");
}

function Outer({ children }: { children?: Children }, $ctx: RenderContext) {
  $ctx.used($file);
  return $h($k(Kind, { children: children }));
}

function Meter($props: unknown, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  let count = 0;
  return (
    $h("<div", $c($ctx, "dxjp", $file, [], [], $load), ">", $k(Kind, { children: $h("<span data-r=\"dxjp0\">", $t(count), "</span>") }), $k(Kind, { children: "fixed" }), "</div>")
  );
}

const code = "<b>one</b>\n\"two\" & three";

export default function Page($props: unknown, $ctx: RenderContext) {
  $ctx.used($file);
  return (
    $h("<main>", $k(Lines, { children: code }), $k(Lines, { children: "plain & <simple>" }), $k(Lines, { children: $h("&copy; kept") }), $k(Value, { children: (value) => `${value} of <10>` }), $k(List, { items: ["a", "<b>"], children: (item) => $h("<li>", $t(item), "</li>") }), $k(Kind, { children: null }), $k(Kind, { children: undefined }), $k(Kind, { children: false }), $k(Kind, { children: "" }), $k(Kind, { children: 3 }), $k(Kind, { children: [1, 2] }), $k(Kind, { children: $h("one ", $t(2)) }), $k(Kind, { children: $h("<b>element</b>") }), $k(Outer, { children: "through" }), $k(Meter, {}), "</main>")
  );
}
