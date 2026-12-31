import { $a, $c, $d, $given, $h, $island, $k, $late, $s, $t, $takes, $v, type RenderContext } from "statosphere/render";
import type { Children } from "statosphere";
const $file = "input.tsx";

interface ButtonProps {
  class?: string;
  type?: "button" | "submit";
  disabled?: boolean;
  onClick?: (event: MouseEvent) => void;
  children?: Children;
}

export function Button({ class: name = "", children, ...rest }: ButtonProps, $ctx: RenderContext, $load?: string, $own?: string) {
  $ctx.used($file);
  return (
    $h("<button", $s("button", { class: ["button", name], type: "button", ...rest }, $ctx, $file, 348, "13:52", { root: $own !== undefined, later: [$own === undefined ? $late($ctx, "dzeh", $load, $own) : $c($ctx, "dzeh", $file, [], [], $load), $own ?? ""].join("") }), ">", $t(children), "</button>")
  );
}

export function Counter($props: unknown, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  let count = 0;
  return (
    $h("<div", $c($ctx, "vdir", $file, [], [], $load), ">", $k(Button, { onClick: $given, disabled: count > 2, children: "Add" }, undefined, " data-o=\"vdir0\""), "<b data-r=\"vdir1\">", $t(count), "</b></div>")
  );
}

export function Choice({ value, onPick }: { value: string; onPick?: (value: string) => void }, $ctx: RenderContext, $load?: string, $own?: string, $got = true, $data = $island("auto")) {
  $ctx.used($file), $takes({ onPick: onPick }, $file, 623, "Choice");
  return (
    $h("<button type=\"button\"", !$own ? $late($ctx, "pcnu", $load, $own) : $c($ctx, "pcnu", $file, [value], [758], $load, $data), $own ?? "", ">", $d($data, $t(value)), "</button>")
  );
}

export function Detail({ id, onOpen }: { id: string; onOpen?: (id: string, open: boolean) => void }, $ctx: RenderContext, $load?: string, $own?: string, $got = true, $data = $island("auto")) {
  $ctx.used($file), $takes({ onOpen: onOpen }, $file, 826, "Detail");
  let seen = 0;
  return (
    $h("<details", $c($ctx, "klgj", $file, [id], [1118], $load, $data), $own ?? "", ">", $d($data, "<summary>", $t(onOpen !== undefined ? $h("<b data-r=\"klgj0\">", $t(seen), "</b>") : $h("<i>", $t(id), "</i>")), "</summary><button type=\"button\" data-r=\"klgj1\">Open</button>"), "</details>")
  );
}

export function Row({ id, onOpen }: { id: string; onOpen?: (id: string) => void }, $ctx: RenderContext, $load?: string, $own?: string) {
  $ctx.used($file), $takes({ onOpen: onOpen }, $file, 1213, "Row");
  return $h("<button type=\"button\"", !$own ? $late($ctx, "nnvj", $load, $own) : $c($ctx, "nnvj", $file, [id], [1215], $load), $own ?? "", ">", $t(id), "</button>");
}

export function Gate({ shut, onClick }: { shut: boolean; onClick?: () => void }, $ctx: RenderContext, $load?: string, $own?: string) {
  $ctx.used($file), $takes({ onClick: onClick }, $file, 1377, "Gate");
  return $h("<p", $a("title", shut ? "shut" : "open"), $own === undefined ? $late($ctx, "kmjw", $load, $own) : $c($ctx, "kmjw", $file, [shut], [1379], $load), $own ?? "", ">", $k(Button, { onClick: shut ? undefined : onClick, children: "Go" }, undefined, $own === undefined ? undefined : " data-o=\"kmjw0\""), "</p>");
}

export function Picker({ values }: { values: string[] }, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  let picked = "none";
  function pick(value: string) {
    picked = value;
  }
  return (
    $h("<div", $c($ctx, "ktcu", $file, [], [], $load), ">", $t(values.map((value) => (
        $h($k(Choice, { value: value, onPick: $given }, undefined, " data-o=\"ktcu0\""))
      ))), $t(values.map((value) => (
        $h($k(Button, { onClick: $given, children: value }, undefined, " data-o=\"ktcu1\"" + $v($ctx, "s", $file, [value], [1870])))
      ))), $k(Row, { id: picked, onOpen: $given }, undefined, " data-o=\"ktcu2\""), $k(Gate, { shut: picked === "none", onClick: $given }, undefined, " data-o=\"ktcu3\""), "<b data-r=\"ktcu4\">", $t(picked), "</b></div>")
  );
}

export default function Page($props: unknown, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  return (
    $h("<main", $c($ctx, "ynor", $file, [], [], $load), ">", $k(Counter, {}), $k(Picker, { values: ["a", "b"] }), $k(Button, { class: "plain", children: "Static" }), $k(Choice, { value: "alone" }), $k(Detail, { id: "x", onOpen: $given }, undefined, " data-o=\"ynor0\""), $k(Detail, { id: "y" }), "</main>")
  );
}
