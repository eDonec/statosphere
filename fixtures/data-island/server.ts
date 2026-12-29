import { $a, $c, $d, $h, $island, $k, $list, $row, $select, $t, type RenderContext } from "statosphere/render";
const $file = "input.tsx";
export function Note({ text }: { text: string }, $ctx: RenderContext, $load?: string, $own?: string, $got = true, $data = $island("auto")) {
  $ctx.used($file);
  let copied = false;
  return (
    $h("<p", $own === "" ? "" : $c($ctx, "pxod", $file, [text], [172], $load, $data), ">", $d($data, "<button type=\"button\"", $a("disabled", copied), $own === "" ? "" : " data-r=\"pxod0\"", ">Copy</button>"), "</p>")
  );
}

export function Meter({ value }: { value: number }, $ctx: RenderContext, $load?: string, $own?: string) {
  $ctx.used($file);
  let shown = false;
  return $h("<button type=\"button\"", $a("aria-pressed", shown), $own === "" ? "" : $c($ctx, "dxjp", $file, [value], [357], $load), ">Show</button>");
}

export function Picker({ names }: { names: string[] }, $ctx: RenderContext, $load?: string, $own?: string, $got = true, $data = $island("always")) {
  $ctx.used($file);
  let picked = "b";
  return (
    $h("<select", $c($ctx, "ktcu", $file, [names], [590], $load, $data), ">", $d($data, $select(picked, $list($ctx, $file, 590, 678, $data, 0, names, names.filter((name) => name <= picked), (name) => $row(name, $h("<option data-r=\"ktcu0\">", $t(name), "</option>"))))), "</select>")
  );
}

export default function Page($props: unknown, $ctx: RenderContext) {
  $ctx.used($file);
  return (
    $h("<main>", $k(Note, { text: "A <short> text" }), $k(Note, { text: `<b>${"long ".repeat(500)}</b>` }), $k(Meter, { value: 2 }), $k(Picker, { names: ["a", "b", "c"] }), "</main>")
  );
}
