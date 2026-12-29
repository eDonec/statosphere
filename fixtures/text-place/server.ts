import { $a, $b, $c, $d, $h, $island, $k, $row, $rows, $t, $v, type RenderContext } from "statosphere/render";
const $file = "input.tsx";
function Icon($props: unknown, $ctx: RenderContext) {
  $ctx.used($file);
  return $h("<svg aria-hidden=\"true\"></svg>");
}

function Maybe({ on }: { on: boolean }, $ctx: RenderContext) {
  $ctx.used($file);
  return on ? $h("<b>on</b>") : null;
}

export function Day({ noted = false, units = 0 }: { noted?: boolean; units?: number }, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  let day = 1;
  let name = "";

  return (
    $h("<div class=\"day\"", $c($ctx, "wutg", $file, [], [], $load), "><button data-r=\"wutg0\">Next</button><em data-r=\"wutg1\">", $t(day), "<small>first</small></em><i data-r=\"wutg2\">", $t(day), $t(noted && $h("<small>note</small>")), "</i><i data-r=\"wutg3\">", $t(noted ? $h("<small>note</small>") : null), $t(name), "</i><u data-r=\"wutg4\"><small data-r=\"wutg5\">one</small>", $t(name), "<small>two</small>", $t(day), "</u><p>", $k(Icon, {}), $t(name), "<small data-r=\"wutg6\">before</small></p><p data-r=\"wutg7\">", $b($ctx, $file, "26:11", -1, [{ marker: "wutg8", last: 8, name: "b", start: 697, end: 708, html: () => $h("<b data-r=\"wutg8\">open</b>") }]), $t(name), "</p><p data-r=\"wutg9\">", $t(name), $t(null), "</p><s><span data-r=\"wutg10\">", $t(day), "</span>", $t(units && $h("<small>zero</small>")), "</s><s><span data-r=\"wutg11\">", $t(day), "</span>", $k(Maybe, { on: noted }), "</s><s>Day <span data-r=\"wutg12\">", $t(day), "</span></s><s><span data-r=\"wutg13\">", $t(day), "</span><span data-r=\"wutg14\">", $t(name), "</span></s></div>")
  );
}

export function Root({ names }: { names: string[] }, $ctx: RenderContext, $load?: string, $data = $island("auto")) {
  $ctx.used($file);
  let at = 0;

  return (
    $h("<button", $c($ctx, "kknh", $file, [names], [1029], $load, $data), ">", $d($data, $t(names[at] ?? ""), "<small>of ", $t(names.length), "</small>"), "</button>")
  );
}

export function Picks({ items }: { items: string[] }, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  let chosen = 0;

  return (
    $h("<ul", $c($ctx, "zoql", $file, [], [], $load), ">", $t(items.map((item, i) => (
        $h("<li data-r=\"zoql0\"", $a("data-i", i), $v($ctx, "s", $file, [item], [1308]), "><button data-r=\"zoql1\"", $a("data-i", i), ">pick</button>", $t(chosen === i ? item : ""), "</li>")
      ))), "</ul>")
  );
}

export function Rows($props: unknown, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  let rows = [{ id: 1, name: "a" }, { id: 2 }];

  return (
    $h("<ul", $c($ctx, "rkjr", $file, [], [], $load), ">", $rows($ctx, $file, 1494, 1708, "rkjr0", rows, (row) => (
        $row(row.id, $h("<li>", $t(row.name ?? ""), "<button data-r=\"rkjr2\">add</button>", $t(row.id), "</li>"))
      ), $h("<li> <button data-r=\"rkjr2\">add</button> </li>")), "</ul>")
  );
}

export default function Page($props: unknown, $ctx: RenderContext) {
  $ctx.used($file);
  return (
    $h("<main>", $k(Day, {}), $k(Day, { noted: true }), $k(Root, { names: ["a", "b"] }), $k(Picks, { items: ["x", "y"] }), $k(Rows, {}), "</main>")
  );
}
