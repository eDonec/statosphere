import { $a, $c, $d, $h, $island, $k, $t, $v, type RenderContext } from "statosphere/render";
const $file = "input.tsx";
const prefix = "#";
const unused = "only the build reads this";

interface Row { label: string; count: number }

export function Captures({ p, user, whole, items, extra, start }: {
  p: { name: string };
  user: { name: string };
  whole: { a: number };
  items: Row[];
  extra: { note: string } | null;
  start: string;
}, $ctx: RenderContext, $load?: string, $own?: string, $got = true, $data = $island("auto")) {
  $ctx.used($file);
  let msg = start;
  let count = 0;

  return (
    $h("<div class=\"captures\"", $c($ctx, "iuak", $file, [msg, p?.name ?? null, user?.name ?? null, whole, extra?.note ?? null], [345, 484, 543, 627, 797], $load, $data), ">", $d($data, "<p>", $t(unused), "</p><button data-r=\"iuak0\">name</button><button data-r=\"iuak1\">upper</button><button data-r=\"iuak2\">whole</button><button data-r=\"iuak3\">count</button>", $t(extra && $h("<button data-r=\"iuak4\">note</button>")), "<ul>", $t(items.map((item, i) => (
          $h("<li><button data-r=\"iuak5\"", $v($ctx, "s", $file, [item?.label ?? null], [927]), ">s</button><button data-r=\"iuak6\"", $v($ctx, "n", $file, [item?.count ?? null], [1000]), ">n</button><button data-r=\"iuak7\"", $a("data-i", i), $v($ctx, "j", $file, [item?.label ?? null, item?.count ?? null], [1076, 1090]), ">j</button></li>")
        ))), "</ul><output data-r=\"iuak8\">", $t(msg), "</output>"), "</div>")
  );
}

export default function Page($props: unknown, $ctx: RenderContext) {
  $ctx.used($file);
  return (
    $h($k(Captures, { p: { name: "Ada" }, user: { name: "ada" }, whole: { a: 1 }, items: [{ label: "x", count: 1 }, { label: "y & z", count: 2 }], extra: null, start: "ready" }))
  );
}
