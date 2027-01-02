import { $c, $d, $h, $island, $k, $late, $q, $row, $rows, $s, $shows, $t, $without, type RenderContext } from "statosphere/render";
const $file = "input.tsx";
interface Entry { id: string; role: string; text: string }

function Bubble({ align = "start", class: extra, children, ...props }: { align?: string; class?: string; children?: JSX.Child; id?: string; title?: string }, $ctx: RenderContext, $load?: string, $own?: string, $got = true) {
  $ctx.used($file), $shows($ctx, $got);
  return (
    $h("<div", $s("div", { "data-slot": "bubble", "data-align": $got ? align : null, class: ["bubble", extra], ...$without(props, "div", ["data-align"], $file, "5:74", "Bubble") }, $ctx, $file, 304, "5:74", { root: $own !== undefined, later: [$own === undefined ? $late($ctx, "cvua", $load, $own) : $c($ctx, "cvua", $file, [], [], $load, undefined, true), $own ?? ""].join("") }), ">", $t(children), "</div>")
  );
}

function Panel({ head, children }: { head: JSX.Child; children?: JSX.Child }, $ctx: RenderContext) {
  $ctx.used($file);
  return $h("<section><header>", $t(head), "</header>", $t(children), "</section>");
}

function Badge({ text }: { text: string }, $ctx: RenderContext, $load?: string, $own?: string, $got = true) {
  $ctx.used($file), $shows($ctx, $got);
  return $h($k(Bubble, { class: "badge", children: $h("<span", $own === undefined ? "" : " data-r=\"wgdd0\"", ">", $t($got ? text : null), "</span>") }, $load, $own === undefined ? undefined : $q($ctx, "wgdd", $file, [], [], $load, "", $own)));
}

export function Chat({ start }: { start: Entry[] }, $ctx: RenderContext, $load?: string, $own?: string, $got = true, $data = $island("auto")) {
  $ctx.used($file);
  let entries = start;
  let mine = "user";

  return (
    $h("<div", $c($ctx, "volb", $file, [entries], [671], $load, $data), ">", $d($data, "<button type=\"button\" data-r=\"volb0\">Turn</button><button type=\"button\" data-r=\"volb1\">Add</button><div>", $rows($ctx, $file, 948, 1144, "volb2", entries, (entry) => (
          $row(entry.id, $h($k(Bubble, { align: entry.role === mine ? "end" : "start", title: entry.text, children: $h($k(Bubble, { children: $h("<span data-r=\"volb4\">", $t(entry.text), "</span>") })) }, undefined, " data-o=\"volb3\"")))
        ), $h($k(Bubble, { align: null, title: null, children: $h($k(Bubble, { children: $h("<span data-r=\"volb4\"> </span>") })) }, undefined, " data-o=\"volb3\"", false)), [["volb4", "30:21\n`children` of `<Bubble>`, in `children` of `<Bubble>`"]], false, "28:10"), "</div><ul>", $rows($ctx, $file, 1179, 1498, "volb5", entries, (entry, i) => (
          $row(entry.id, $h("<li>", $k(Panel, { head: $h("<b><span data-r=\"volb6\">", $t(i), "</span>: <span data-r=\"volb7\">", $t(entry.role), "</span></b>"), children: $h($k(Badge, { text: entry.text }, undefined, " data-o=\"volb8\""), "<i class=\"fixed\">Fixed</i>", $t(" "), "<span data-r=\"volb9\">", $t(entry.text), "</span>") }), $k(Panel, { head: "Plain", children: $h("<hr>") }), "</li>"))
        ), $h("<li>", $k(Panel, { head: $h("<b><span data-r=\"volb6\"> </span>: <span data-r=\"volb7\"> </span></b>"), children: $h($k(Badge, { text: null }, undefined, " data-o=\"volb8\"", false), "<i class=\"fixed\">Fixed</i>", $t(" "), "<span data-r=\"volb9\"> </span>") }), $k(Panel, { head: "Plain", children: $h("<hr>") }), "</li>"), [["volb6", "37:29\n`head` of `<Panel>`"], ["volb7", "37:34\n`head` of `<Panel>`"], ["volb8", "38:15\n`children` of `<Panel>`"], ["volb9", "40:20\n`children` of `<Panel>`"]], false, "35:10"), "</ul>"), "</div>")
  );
}

export default function Page($props: unknown, $ctx: RenderContext) {
  $ctx.used($file);
  return $h($k(Chat, { start: [{ id: "a", role: "user", text: "Hi" }, { id: "b", role: "model", text: "Hello" }] }));
}
