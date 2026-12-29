import { $c, $d, $given, $h, $island, $k, $s, $t, $takes, $v, type RenderContext } from "statosphere/render";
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
    $h("<button", $s("button", { class: ["button", name], type: "button", ...rest }, $ctx, $file, 348, "13:52", { root: $own !== undefined }), $own === undefined ? "" : $c($ctx, "dzeh", $file, [], [], $load), $own ?? "", ">", $t(children), "</button>")
  );
}

export function Counter($props: unknown, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  let count = 0;
  return (
    $h("<div", $c($ctx, "vdir", $file, [], [], $load), ">", $k(Button, { onClick: $given, disabled: count > 2, children: $h("Add") }, undefined, " data-o=\"vdir0\""), "<b data-r=\"vdir1\">", $t(count), "</b></div>")
  );
}

export function Choice({ value, onPick }: { value: string; onPick?: (value: string) => void }, $ctx: RenderContext, $load?: string, $own?: string, $data = $island("auto")) {
  $ctx.used($file), $takes({ onPick: onPick }, $file, "31:24");
  return (
    $h("<button type=\"button\"", !$own ? "" : $c($ctx, "pcnu", $file, [value], [758], $load, $data), $own ?? "", ">", $d($data, $t(value)), "</button>")
  );
}

export function Detail({ id, onOpen }: { id: string; onOpen?: (id: string, open: boolean) => void }, $ctx: RenderContext, $load?: string, $own?: string, $data = $island("auto")) {
  $ctx.used($file), $takes({ onOpen: onOpen }, $file, "39:24");
  let seen = 0;
  return (
    $h("<details", $c($ctx, "klgj", $file, [id], [1118], $load, $data), $own ?? "", ">", $d($data, "<summary>", $t(onOpen !== undefined ? $h("<b data-r=\"klgj0\">", $t(seen), "</b>") : $h("<i>", $t(id), "</i>")), "</summary><button type=\"button\" data-r=\"klgj1\">Open</button>"), "</details>")
  );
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
        $h($k(Button, { onClick: $given, children: $h($t(value)) }, undefined, " data-o=\"ktcu1\"" + $v($ctx, "s", $file, [value], [1516])))
      ))), "<b data-r=\"ktcu2\">", $t(picked), "</b></div>")
  );
}

export default function Page($props: unknown, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  return (
    $h("<main", $c($ctx, "ynor", $file, [], [], $load), ">", $k(Counter, {}), $k(Picker, { values: ["a", "b"] }), $k(Button, { class: "plain", children: $h("Static") }), $k(Choice, { value: "alone" }), $k(Detail, { id: "x", onOpen: $given }, undefined, " data-o=\"ynor0\""), $k(Detail, { id: "y" }), "</main>")
  );
}
