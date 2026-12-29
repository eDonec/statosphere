import { $a, $c, $d, $h, $island, $k, $m, $row, $rows, $t, type RenderContext } from "statosphere/render";
const $file = "input.tsx";
function Entry({ label, step }: { label: string; step: number }, $ctx: RenderContext, $load?: string, $own?: string, $got = true, $data = $island("auto")) {
  $ctx.used($file);
  let first = label;
  let count = 0;
  return (
    $h("<li", $a("data-now", label), $own === "" ? "" : $c($ctx, "zhyo", $file, [step, first], [211, 231], $load, $data), $own ?? "", ">", $d($data, "<button type=\"button\"", $own === "" ? "" : " data-r=\"zhyo0\"", ">", $t(`${first} ${count}`), "</button><i>", $t(first), "</i>"), "</li>")
  );
}

function Entries($props: unknown, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  let label = "a";
  let items = [{ id: 1, label: "a" }];
  return (
    $h("<section", $c($ctx, "dxoe", $file, [], [], $load), "><button type=\"button\" data-r=\"dxoe0\">Add</button><ol>", $k(Entry, { label: label, step: 1 }, undefined, " data-o=\"dxoe1\""), "</ol><ul>", $rows($ctx, $file, 703, 803, "dxoe2", items, (item) => (
          $row(item.id, $h($k(Entry, { label: item.label, step: item.id }, undefined, "")))
        ), $h($m([], (($file: string) => ($ctx.used($file), $h("<li><button type=\"button\"> </button><i> </i></li>")))("input.tsx"))), [], false, "32:10"), "</ul></section>")
  );
}

export default function Page($props: unknown, $ctx: RenderContext) {
  $ctx.used($file);
  return (
    $h("<main>", $k(Entries, {}), "<ol>", $k(Entry, { label: "alone", step: 2 }), "</ol></main>")
  );
}
