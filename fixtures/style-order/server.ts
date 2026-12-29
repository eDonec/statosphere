import { $a, $b, $c, $d, $h, $island, $k, $row, $rows, $t, type RenderContext } from "statosphere/render";
const $file = "input.tsx";
export function Frame({ pad }: { pad: string }, $ctx: RenderContext, $load?: string, $own?: string, $got = true, $data = $island("auto")) {
  $ctx.used($file);
  let n = 1;
  const size = `${n}px`;
  return (
    $h("<button", $c($ctx, "omii", $file, [pad], [215], $load, $data), ">", $d($data, "<b", $a("style", { color: "red", margin: size, "margin-top": pad }), " data-r=\"omii0\">", $t(n), "</b><i", $a("style", { margin: "2px", "margin-top": `${n}px` }), " data-r=\"omii1\">", $t(n), "</i><s", $a("style", { margin: "2px", "margin-top": size }), " data-r=\"omii2\">", $t(n), "</s>", $b($ctx, $file, "9:8", -1, [{ marker: "omii3", last: 3, name: "u", start: 376, end: 469, html: () => $h("<u", $a("style", { color: "red", padding: null, "padding-top": null }), " data-r=\"omii3\">more</u>") }])), "</button>")
  );
}

export function Frames($props: unknown, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  let sizes = ["1px", "2px"];
  return (
    $h("<ul", $c($ctx, "wumt", $file, [], [], $load), ">", $rows($ctx, $file, 630, 753, "wumt0", sizes, (size) => $row(size, $h("<li", $a("style", { color: "red", "margin-left": size, "margin-inline-start": "3px" }), ">", $t(size), "</li>")), $h("<li", $a("style", { color: "red", "margin-left": null, "margin-inline-start": null }), "> </li>")), "</ul>")
  );
}

export default function Page($props: unknown, $ctx: RenderContext) {
  $ctx.used($file);
  return (
    $h("<main>", $k(Frame, { pad: "2px" }), $k(Frames, {}), "</main>")
  );
}
