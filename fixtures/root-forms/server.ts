import { $a, $bare, $c, $e, $given, $h, $held, $k, $late, $lost, $n, $named, $q, $s, $t, $u, $which, type RenderContext } from "statosphere/render";
import type { Children } from "statosphere";
const $file = "input.tsx";

type Rest = { children?: Children } & Omit<JSX.IntrinsicElements["button"], "children">;

function Button({ children, ...rest }: Rest, $ctx: RenderContext, $load?: string, $own?: string) {
  $ctx.used($file);
  return $h("<button", $s("button", { type: "button", ...rest }, $ctx, $file, 214, "6:32", { root: $own !== undefined, later: [$own === undefined ? $late($ctx, "dzeh", $load, $own) : $c($ctx, "dzeh", $file, [], [], $load, undefined, true), $own ?? ""].join("") }), ">", $t(children), "</button>");
}

function Badge({ render, children, ...props }: { render?: (props: { children?: Children }) => JSX.Element; children?: Children } & Omit<JSX.IntrinsicElements["span"], "children">, $ctx: RenderContext, $load?: string, $own?: string) {
  $ctx.used($file);
  return render ? ($lost($own, $file, "10:19"), $h($k(Slot, { render: render, children: children }))) : $h("<span", $s("span", { ...props }, $ctx, $file, 496, "10:67", { root: $own !== undefined, later: [$own === undefined ? $late($ctx, "fnyv", $load, $own) : $c($ctx, "fnyv", $file, [], [], $load), $own ?? ""].join("") }), ">", $t(children), "</span>");
}

function Slot({ render, children }: { render: (props: { children?: Children }) => JSX.Element; children?: Children }, $ctx: RenderContext) {
  $ctx.used($file);
  return $h($t(render({ children })));
}

function FieldError({ children, ...props }: { children?: Children } & Omit<JSX.IntrinsicElements["p"], "children">, $ctx: RenderContext, $load?: string, $own?: string) {
  $ctx.used($file);
  if (!children) return $bare($ctx, $own, null);
  return $h("<p", $s("p", { role: "alert", ...props }, $ctx, $file, 863, "19:26", { root: $own !== undefined, later: [$own === undefined ? $late($ctx, "dfjs", $load, $own) : $c($ctx, "dfjs", $file, [], [], $load), $own ?? ""].join("") }), ">", $t(children), "</p>");
}

function Press({ as, children, ...rest }: { as?: typeof Button | "a"; href?: string } & Rest, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  const Tag = as ?? Button;
  let times = 0;
  return ($which(Tag, ["input.tsx#Button", "a"], $file, "25:10") === 0 ? $h($k($held(Tag, $file, 1051, "25:10"), { ...rest, title: `${times}`, onClick: $given, children: children }, $load, $q($ctx, "qkkn", $file, [], [], $load))) : $h($e($n(Tag, ["a"], $file, "25:11"), $s("a", { ...rest, title: undefined, onClick: undefined }, $ctx, $file, 1056, "25:15", { root: true, later: $a("title", `${times}`) }), $c($ctx, "lszt", $file, [], [], $load), ">", $t(children))));
}

export function Filter($props: unknown, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  let on = false;
  return (
    $h("<section", $c($ctx, "avks", $file, [], [], $load), ">", $k(Badge, { "aria-pressed": on, onClick: $given, children: "Open" }, undefined, " data-o=\"avks0\""), $k(Badge, { render: (props) => $h("<a", $u("href", "/", $ctx, $file, 1319, "a"), ">", $t(props.children), "</a>"), children: "Link" }), $k(FieldError, { hidden: !on, children: "Wrong" }, undefined, " data-o=\"avks1\""), $k(FieldError, { hidden: !on }, undefined, " data-o=\"avks2\""), "</section>")
  );
}

export default function Page($props: unknown, $ctx: RenderContext) {
  $ctx.used($file);
  return (
    $h("<main>", $k(Filter, {}), $k(Badge, { class: "still", children: "Still" }), $k(FieldError, {}), $k(Press, { children: "Button" }), $k(Press, { as: "a", href: "/", children: "Link" }), "</main>")
  );
}

$named(Button, "input.tsx#Button");