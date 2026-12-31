import { $a, $c, $d, $fills, $get, $h, $island, $k, $late, $p, $rests, $row, $rows, $t, $x, type RenderContext } from "statosphere/render";
import type { Children } from "statosphere";
const $file = "input.tsx";

const Shared = $x("Shared", "ntfiuq");

function Part({ value, children }: { value: string; children?: Children }, $ctx: RenderContext, $load?: string, $own?: string, $got = true, $data = $island("auto")) {
  $ctx.used($file);
  let start = $got ? value : undefined;
  let open = false;
  return (
    $h($p($ctx, Shared, { start: $got ? $got ? start : null : null }, $h("<p", $a("title", open ? "open" : "shut"), $c($ctx, "rlad", $file, [$got ? [start] : null], [191], $load, $data), " data-x=\"ntfiuq\"", $own ?? "", ">", $d($data, $t(children)), "</p>"), $file, "9:6", !!($got), $got))
  );
}

function Name($props: unknown, $ctx: RenderContext, $load?: string, $own?: string, $got = true, $still = $rests($ctx, Shared), $fed = $fills($ctx, Shared)) {
  $ctx.used($file);
  const { start } = $get($ctx, Shared, $file, 449, 461, "18:21", "start");
  return $h("<b", $still ? $late($ctx, "rhry", $load, $own) : $c($ctx, "rhry", $file, [], [], $load), ">", $t($fed ? start : null), "</b>");
}

function Rows($props: unknown, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  let rows = [{ id: 1, name: "one" }];
  return (
    $h("<section", $c($ctx, "rkjr", $file, [], [], $load), "><button type=\"button\" data-r=\"rkjr0\">Add</button><ul>", $rows($ctx, $file, 732, 885, "rkjr1", rows, (row) => (
          $row(row.id, $h("<li>", $k(Part, { value: row.name, children: $h($k(Name, {})) }, undefined, " data-o=\"rkjr2\""), "</li>"))
        ), $h("<li>", $k(Part, { value: null, children: $h($k(Name, {})) }, undefined, " data-o=\"rkjr2\"", false), "</li>"), [["rkjr2", "32:13\n"]], false, "30:10"), "</ul></section>")
  );
}

export default function Page($props: unknown, $ctx: RenderContext) {
  $ctx.used($file);
  return (
    $h("<main>", $k(Rows, {}), $k(Part, { value: "still", children: $h($k(Name, {})) }), "</main>")
  );
}
