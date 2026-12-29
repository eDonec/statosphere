import { $a, $c, $d, $h, $island, $k, $nl, $row, $rows, $t, type RenderContext } from "statosphere/render";
import type { Children } from "statosphere";
const $file = "input.tsx";

interface Part {
  id: string;
  code: boolean;
  text: string;
}

function Line({ children }: { children?: Children }, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  const at = undefined;
  const name = $ctx.id();
  
  return $h("<p", $a("id", name), $c($ctx, "zgqo", $file, [], [], $load), ">", $t(children), "</p>");
}

export function Thread({ first }: { first: { id: string; parts: Part[] }[] }, $ctx: RenderContext, $load?: string, $own?: string, $got = true, $data = $island("auto")) {
  $ctx.used($file);
  let messages = first;
  let picked = "";
  return (
    $h("<div", $c($ctx, "tdue", $file, [messages], [455], $load, $data), ">", $d($data, "<output data-r=\"tdue0\">", $t(picked), "</output>", $rows($ctx, $file, 550, 912, "tdue1", messages, (message) => (
        $row(message.id, $h("<article>", $rows($ctx, $file, 662, 883, "tdue3", message.parts, (part) =>
            part.code ? $row("0:" + (part.id), $h("<pre>", $nl($t(part.text)), "</pre>")) : $row("1:" + (part.id), $h("<div>", $k(Line, { children: $h("<span data-r=\"tdue6\">", $t(part.text), "</span>") }), "</div>")), [$h("<pre> </pre>"), $h("<div>", $k(Line, { children: $h("<span data-r=\"tdue6\"> </span>") }), "</div>")], [["tdue6", "28:157\n`children` of `<Line>`"]], true, "27:12"), "</article>"))
      ), $h("<article>", $rows($ctx, $file, 662, 883, "tdue3", null, (part) =>
            part.code ? $row("0:" + (part.id), $h("<pre>", $nl($t(part.text)), "</pre>")) : $row("1:" + (part.id), $h("<div>", $k(Line, { children: $h("<span data-r=\"tdue6\">", $t(part.text), "</span>") }), "</div>")), [$h("<pre> </pre>"), $h("<div>", $k(Line, { children: $h("<span data-r=\"tdue6\"> </span>") }), "</div>")], [["tdue6", "28:157\n`children` of `<Line>`"]], true, "27:12"), "</article>"), [], true, "25:8"), "<button type=\"button\" data-r=\"tdue7\">Clear</button>"), "</div>")
  );
}

export default function Page($props: unknown, $ctx: RenderContext) {
  $ctx.used($file);
  return $h("<main>", $k(Thread, { first: [{ id: "a", parts: [{ id: "1", code: true, text: "x" }, { id: "2", code: false, text: "y" }] }] }), "</main>");
}
