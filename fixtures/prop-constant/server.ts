import { $a, $c, $d, $get, $h, $island, $k, $late, $maybe, $o, $p, $rests, $t, $x, type RenderContext } from "statosphere/render";
const $file = "input.tsx";
let made = 0;
const next = (): string => `field-${made++}`;

const Size = $x("Size", "xbryux", { size: 1 });

function Field({ id, label }: { id?: string; label: string }, $ctx: RenderContext, $load?: string, $own?: string, $got = true, $data = $island("auto")) {
  $ctx.used($file);
  const own = id ?? next();
  const long = label.length > 3;
  return (
    $h("<p", $a("data-long", long), $own === undefined ? $late($ctx, "bick", $load, $own) : $c($ctx, "bick", $file, [$maybe(id)], [133], $load, $data), $own ?? "", ">", $d($data, "<label", $a("for", own), $own === undefined ? "" : " data-r=\"bick0\"", ">", $t(label), "</label><input", $a("id", own), $own === undefined ? "" : " data-r=\"bick1\"", ">"), "</p>")
  );
}

function Read({ label }: { label: string }, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  const { size } = $get($ctx, Size, $file, 423, 433, "18:20", "size");
  const shown = label.repeat(size);
  let log = "";
  return (
    $h("<button type=\"button\"", $a("title", shown), $c($ctx, "kpvc", $file, [label, $rests($ctx, Size) ? { size } : null], [451, 464], $load), ">", $t(log), "</button>")
  );
}

function Form($props: unknown, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  let id = undefined;
  let size = 1;
  return (
    $o([Size], $h("<form", $c($ctx, "tegc", $file, [], [], $load), " data-x=\"xbryux\"><button type=\"button\" data-r=\"tegc0\">Name</button>", $k(Field, { id: id, label: "Name" }, undefined, " data-o=\"tegc1\""), $p($ctx, Size, { size }, $h($k(Read, { label: "ab" })), $file, "43:8"), "</form>"))
  );
}

export default function Page($props: unknown, $ctx: RenderContext) {
  $ctx.used($file);
  return (
    $h("<main>", $k(Form, {}), $k(Field, { label: "Fixed" }), "</main>")
  );
}
