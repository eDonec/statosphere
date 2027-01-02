import { $c, $e, $given, $h, $held, $island, $k, $late, $mine, $n, $named, $q, $s, $slot, $spare, $t, $takes, $w, $which, $words, type RenderContext } from "statosphere/render";
import { type Children, Slot } from "statosphere";
const $file = "input.tsx";

type Rest = { children?: Children } & Omit<JSX.IntrinsicElements["button"], "children">;
type Props = { render?: JSX.Element } & Rest;

function Toggle({ render, children, ...rest }: Props, $ctx: RenderContext, $load?: string, $own?: string, $got = true, $data = $island("auto")) {
  $ctx.used($file), $takes({ onClick: rest.onClick }, $file, 204, "Toggle");
  let on = false;
  return (
    ($which((render ?? "button"), ["button", "a", "input.tsx#Look"], $file, "9:5") === 0 ? $h($e($n(render ?? $spare("button", { type: "button" }), ["button"], $file, "10:11"), $w("button", $slot({ ...rest, class: on ? "on" : "off", style: { color: on ? "red" : "blue" }, "aria-pressed": on, children: children }, rest, "render", render ?? $spare("button", { type: "button" }), $file, "9:5"), $ctx, $file, 343, "11:7", { data: $data, root: true }, $c($ctx, "kfyh", $file, [$mine(render, "aria-pressed") ?? rest["aria-pressed/render"] ?? null, $words($mine(render, "class") ?? rest["class/render"], false) ?? null, $words($mine(render, "style") ?? rest["style/render"], true) ?? null], [301, 301, 301], $load, $data), $own ?? ""))) : $which((render ?? "button"), ["button", "a", "input.tsx#Look"], $file, "9:5") === 1 ? $h($e($n(render ?? $spare("button", { type: "button" }), ["a"], $file, "10:11"), $w("a", $slot({ ...rest, class: on ? "on" : "off", style: { color: on ? "red" : "blue" }, "aria-pressed": on, children: children }, rest, "render", render ?? $spare("button", { type: "button" }), $file, "9:5"), $ctx, $file, 343, "11:7", { data: $data, root: true }, $c($ctx, "sigt", $file, [$mine(render, "aria-pressed") ?? rest["aria-pressed/render"] ?? null, $words($mine(render, "class") ?? rest["class/render"], false) ?? null, $words($mine(render, "style") ?? rest["style/render"], true) ?? null], [301, 301, 301], $load, $data), $own ?? ""))) : $h($k($held(render ?? $spare("button", { type: "button" }), $file, 285, "9:5"), $slot({ ...rest, class: on ? "on" : "off", style: { color: on ? "red" : "blue" }, "aria-pressed": on, onClick: $given, children: children }, rest, "render", render ?? $spare("button", { type: "button" }), $file, "9:5"), $load, $q($ctx, "nrgz", $file, [$mine(render, "aria-pressed") ?? rest["aria-pressed/render"] ?? null, $words($mine(render, "class") ?? rest["class/render"], false) ?? null, $words($mine(render, "style") ?? rest["style/render"], true) ?? null], [301, 301, 301], $load, "", $own))))
  );
}

function Still({ render, children, ...rest }: Props, $ctx: RenderContext, $load?: string, $own?: string) {
  $ctx.used($file);
  return (
    $h($e($n(render ?? "b", ["b", "em", "i"], $file, "27:15"), $w("b", $slot({ ...rest, "data-still": true, children: children }, rest, "render", render ?? "b", $file, "27:5"), $ctx, $file, 680, "27:32", { root: $own !== undefined }, $own === undefined ? $late($ctx, "qvzw", $load, $own) : $c($ctx, "qvzw", $file, [], [], $load), $own ?? "")))
  );
}

const Look = ({ children, ...rest }: Rest, $ctx: RenderContext, $load?: string, $own?: string) => ($ctx.used($file), (
  $h("<button", $s("button", { type: "button", ...rest }, $ctx, $file, 811, "34:25", { root: $own !== undefined, later: [$own === undefined ? $late($ctx, "wcqi", $load, $own) : $c($ctx, "wcqi", $file, [], [], $load, undefined, true), $own ?? ""].join("") }), ">", $t(children), "</button>")
));

export default function Page($props: unknown, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  let count = 0;
  return (
    $h("<section", $c($ctx, "ynor", $file, [], [], $load), ">", $k(Toggle, { children: "Own" }), $k(Toggle, { render: $spare("a", {}, { file: $file, at: { href: 988 } }), "href/render": "#bold", "class/render": "link", "aria-pressed/render": "true", children: "Bold" }), $k(Toggle, { render: $spare("a", {}, { file: $file, at: { href: 1077 } }), "href/render": "#more", "class/render": { hot: count > 1 }, "style/render": { top: `${count}px` }, "onClick/render": $given, children: "More" }, undefined, " data-o=\"ynor0\""), $k(Toggle, { render: $spare(Look), "class/render": "look", children: "Look" }), $k(Still, { render: $spare("i"), "title/render": `${count}`, children: "Still" }, undefined, " data-o=\"ynor1\""), $k(Still, { render: $spare("em"), "id/render": "fixed", children: "Fixed" }), "</section>")
  );
}

$named(Look, "input.tsx#Look");