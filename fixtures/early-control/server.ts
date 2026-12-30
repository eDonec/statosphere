import { $a, $c, $get, $given, $h, $k, $o, $p, $row, $rows, $t, $takes, $x, type RenderContext } from "statosphere/render";
import type { Children } from "statosphere";
const $file = "input.tsx";

const Choice = $x("Choice", "pcnupa");

function Box({ checked, onChange, label }: { checked: boolean; onChange: () => void; label: string }, $ctx: RenderContext, $load?: string, $own?: string) {
  $ctx.used($file), $takes({ onChange: onChange }, $file, 111, "Box");
  return $h("<input type=\"checkbox\"", $a("aria-label", label), $a("checked", checked), !$own ? "" : $c($ctx, "sssa", $file, [checked ?? null], [113], $load), $own ?? "", ">");
}

function Unheard({ value }: { value: string }, $ctx: RenderContext, $load?: string, $own?: string) {
  $ctx.used($file);
  return $h("<input", $a("value", value), $own === undefined ? "" : $c($ctx, "zppu", $file, [value ?? null], [317], $load), $own ?? "", ">");
}

function Group({ children }: { children: Children }, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  let value = "a";
  return $o([Choice], $h("<fieldset", $c($ctx, "amip", $file, [], [], $load), " data-x=\"pcnupa\">", $p($ctx, Choice, { value }, $h($t(children)), $file, "15:21"), "</fieldset>"));
}

function Item({ value }: { value: string }, $ctx: RenderContext, $load?: string, $own?: string) {
  $ctx.used($file);
  const group = $get($ctx, Choice, $file, 626, 638, "19:17", "value");
  return $h("<input type=\"radio\" name=\"group\"", $a("aria-label", value), $a("checked", group.value === value), $own === "" ? "" : $c($ctx, "nyfm", $file, [value], [726], $load), ">");
}

function Rows($props: unknown, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  let list = [{ id: 1, on: false }, { id: 2, on: true }];
  const flip = (id: number) => (list = list.map((row) => (row.id === id ? { ...row, on: !row.on } : row)));
  return $h("<ul", $c($ctx, "rkjr", $file, [], [], $load), ">", $rows($ctx, $file, 985, 1098, "rkjr0", list, (row) => $row(row.id, $h("<li><input type=\"checkbox\"", $a("checked", row.on), " data-r=\"rkjr1\"></li>")), $h("<li><input type=\"checkbox\" data-r=\"rkjr1\"></li>")), "</ul>");
}

function Form($props: unknown, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  let on = false;
  let text = "";
  return $h("<form", $c($ctx, "tegc", $file, [], [], $load), ">", $k(Box, { label: "On", checked: on, onChange: $given }, undefined, " data-o=\"tegc0\""), $k(Unheard, { value: text }, undefined, " data-o=\"tegc1\""), "<button type=\"button\" data-r=\"tegc2\">Set</button></form>");
}

export default ($props: unknown, $ctx: RenderContext) => ($ctx.used($file), $h("<main>", $k(Form, {}), $k(Group, { children: $h($k(Item, { value: "a" }), $k(Item, { value: "b" })) }), $k(Rows, {}), "</main>"));
