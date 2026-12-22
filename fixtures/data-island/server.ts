import { $a, $c, $d, $h, $island, $t, type RenderContext } from "statosphere/render";
const $file = "input.tsx";
export function Note({ text }: { text: string }, $ctx: RenderContext, $load?: string, $data = $island("auto")) {
  $ctx.used($file);
  let copied = false;
  return (
    $h("<p", $c($ctx, "pxod", $file, [text], [172], $load, $data), ">", $d($data, "<button type=\"button\"", $a("disabled", copied), " data-r=\"pxod0\">Copy</button>"), "</p>")
  );
}

export function Meter({ value }: { value: number }, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  let shown = false;
  return $h("<button type=\"button\"", $a("aria-pressed", shown), $c($ctx, "dxjp", $file, [value], [357], $load), ">Show</button>");
}

export default function Page($props: unknown, $ctx: RenderContext) {
  $ctx.used($file);
  return (
    $h("<main>", $t(Note({ text: "A <short> text" }, $ctx)), $t(Note({ text: `<b>${"long ".repeat(500)}</b>` }, $ctx)), $t(Meter({ value: 2 }, $ctx)), "</main>")
  );
}
