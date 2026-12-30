import { $a, $anchor, $b, $c, $get, $h, $k, $p, $q, $row, $rows, $shows, $t, $x, type RenderContext } from "statosphere/render";
import type { Children } from "statosphere";
const $file = "input.tsx";

const Menu = $x("Menu", undefined);

function MenuRoot({ children }: { children?: Children }, $ctx: RenderContext) {
  $ctx.used($file);
  const id = $ctx.id();
  return $h($p($ctx, Menu, { id }, $h($t(children)), $file, "7:11"));
}

function Trigger($props: unknown, $ctx: RenderContext) {
  $ctx.used($file);
  const { id } = $get($ctx, Menu, $file, 275, 285, "11:18");
  return $h("<button type=\"button\"", $a("popovertarget", id), ">Open</button>");
}

function Content({ children }: { children?: Children }, $ctx: RenderContext) {
  $ctx.used($file);
  const { id } = $get($ctx, Menu, $file, 430, 440, "16:18");
  return $h("<div popover=\"auto\"", $a("id", id), ">", $t(children), "</div>");
}

function RowMenu({ label }: { label: string }, $ctx: RenderContext, $load?: string, $own?: string, $got = true) {
  $ctx.used($file), $shows($ctx, $got);
  const { length } = $got ? label : [];
  const text = $got ? `${label.trim()} (${length})` : null;
  return (
    $anchor($own === undefined ? undefined : "aoxe", $h($own === undefined ? "" : $c($ctx, "aoxe", $file, [$got & 2 ? null : label], [519], $load), $own ?? ""), $h($k(MenuRoot, { children: $h($k(Trigger, {}), $k(Content, { children: $h($b($ctx, $file, "26:17", $got ? (length > 3) ? 0 : 1 : -1, [{ marker: "aoxe0", last: 0, name: "b", start: 696, end: 709, html: ($on) => $h("<b", $own === undefined ? "" : " data-r=\"aoxe0\"", ">", $t($on && $got ? text : null), "</b>") }, { marker: "aoxe1", last: 1, name: "i", start: 712, end: 725, html: ($on) => $h("<i", $own === undefined ? "" : " data-r=\"aoxe1\"", ">", $t($on && $got ? text : null), "</i>") }], false, $own === undefined, true)) })) })))
  );
}

function Titled({ title }: { title: string }, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  
  return $h($k(MenuRoot, { children: $h("<p>One</p>") }, $load, $q($ctx, "dkkc", $file, [title], [848], $load)));
}

export function List($props: unknown, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  let items = [{ id: 1, name: "Ada" }];
  return (
    $h("<ul", $c($ctx, "fysw", $file, [], [], $load), ">", $rows($ctx, $file, 1006, 1195, "fysw0", items, (item) => (
        $row(item.id, $h("<li data-r=\"fysw1\">", $k(RowMenu, { label: item.name }, undefined, " data-o=\"fysw2\""), "</li>"))
      ), $h("<li data-r=\"fysw1\">", $k(RowMenu, { label: null }, undefined, " data-o=\"fysw2\"", false), "</li>"), [], true, "42:8"), "</ul>")
  );
}

export default function Page($props: unknown, $ctx: RenderContext) {
  $ctx.used($file);
  return (
    $h("<main>", $k(List, {}), $k(RowMenu, { label: "still" }), $k(MenuRoot, { children: $h("<p>Two</p>") }), $k(Titled, { title: "Three" }), "</main>")
  );
}
