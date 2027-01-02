import { $c, $d, $given, $h, $held, $island, $k, $late, $named, $q, $s, $t, $w, $which, type RenderContext } from "statosphere/render";
import type { Children } from "statosphere";
const $file = "input.tsx";

type Rest = { children?: Children } & Omit<JSX.IntrinsicElements["button"], "children">;

function Button({ children, ...rest }: Rest, $ctx: RenderContext, $load?: string, $own?: string) {
  $ctx.used($file);
  return $h("<button", $s("button", { type: "button", ...rest }, $ctx, $file, 214, "6:32", { root: $own !== undefined, later: [$own === undefined ? $late($ctx, "dzeh", $load, $own) : $c($ctx, "dzeh", $file, [], [], $load, undefined, true), $own ?? ""].join("") }), ">", $t(children), "</button>");
}

function Trigger({ render = Button, children, ...rest }: { render?: (props: Rest) => JSX.Element } & Rest, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  let open = false;
  return ($which(render, ["input.tsx#Button", "input.tsx#Bar$render", "input.tsx#Page$render", "input.tsx#renderLink"], $file, "11:10", ["Trigger", "render", 394, 477]) === 0 ? $h($k($held(render, $file, 394, "11:10"), { ...rest, "aria-expanded": open, onClick: $given, children: children }, $load, $q($ctx, "phqs", $file, [], [], $load))) : $which(render, ["input.tsx#Button", "input.tsx#Bar$render", "input.tsx#Page$render", "input.tsx#renderLink"], $file, "11:10", ["Trigger", "render", 394, 477]) === 1 ? $h($k($held(render, $file, 394, "11:10"), { ...rest, "aria-expanded": open, onClick: $given, children: children }, $load, $q($ctx, "izcu", $file, [], [], $load))) : $which(render, ["input.tsx#Button", "input.tsx#Bar$render", "input.tsx#Page$render", "input.tsx#renderLink"], $file, "11:10", ["Trigger", "render", 394, 477]) === 2 ? $h($k($held(render, $file, 394, "11:10"), { ...rest, "aria-expanded": open, onClick: $given, children: children }, $load, $q($ctx, "vlyt", $file, [], [], $load))) : $h($k($held(render, $file, 394, "11:10"), { ...rest, "aria-expanded": open, onClick: $given, children: children }, $load, $q($ctx, "aqqs", $file, [], [], $load))));
}

function Still({ render, children }: { render: (props: Rest) => JSX.Element; children?: Children }, $ctx: RenderContext) {
  $ctx.used($file);
  return $h($k($held(render, $file, 593, "15:10"), { children: children }));
}

const renderLink = $named((props: Rest, $ctx: RenderContext, $load?: string, $own?: string) => ($ctx.used($file), $h("<a", $w("a", { href: "/", ...props }, $ctx, $file, 666, "18:49", { root: $own !== undefined }, $own === undefined ? $late($ctx, "xhfd", $load, $own) : $c($ctx, "xhfd", $file, [], [], $load, undefined, true), $own ?? ""), "</a>")), "input.tsx#renderLink");

export function Bar({ label }: { label: string }, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  let uses = 0;
  return (
    $h("<div", $c($ctx, "qfqa", $file, [], [], $load), ">", $k(Trigger, { children: "Button" }), $k(Trigger, { render: renderLink, children: "Link" }), $k(Trigger, { title: "Named", render: (($outer: RenderContext) => $named(({ children, ...props }, $ctx: RenderContext = $outer, $load?: string, $own?: string, $got = true, $data = $island("auto")) => ($ctx.used($file), $h("<span", $s("span", { role: "button", ...props, onFocus: undefined }, $ctx, $file, 946, "26:86", { root: true }), $c($ctx, "khku", $file, [label], [984], $load, $data), $own ?? "", ">", $d($data, "<i>", $t(children), "</i>"), "</span>")), "input.tsx#Bar$render"))($ctx), children: "Span" }), $k(Still, { render: (($outer: RenderContext) => $named((props, $ctx: RenderContext = $outer) => ($ctx.used($file), $h("<b>", $t(props.children), "</b>")), "input.tsx#Bar$render$2"))($ctx), children: "Still" }), "<button type=\"button\" data-r=\"qfqa0\">", $t(uses), "</button></div>")
  );
}

export default function Page($props: unknown, $ctx: RenderContext) {
  $ctx.used($file);
  return (
    $h("<main>", $k(Bar, { label: "one" }), $k(Trigger, { render: (($outer: RenderContext) => $named((props, $ctx: RenderContext = $outer, $load?: string, $own?: string) => ($ctx.used($file), $h("<em", $w("em", { ...(props as JSX.IntrinsicElements["em"]) }, $ctx, $file, 1314, "37:39", { root: $own !== undefined }, $own === undefined ? $late($ctx, "kseu", $load, $own) : $c($ctx, "kseu", $file, [], [], $load, undefined, true), $own ?? ""), "</em>")), "input.tsx#Page$render"))($ctx), children: "Page" }), "</main>")
  );
}

$named(Button, "input.tsx#Button");