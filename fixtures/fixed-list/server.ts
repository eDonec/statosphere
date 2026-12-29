import { $a, $b, $c, $d, $h, $island, $k, $late, $list, $m, $pick, $row, $rows, $t, $v, type RenderContext } from "statosphere/render";
const $file = "input.tsx";
function Item({ text }: { text: string }, $ctx: RenderContext) {
  $ctx.used($file);
  return $h("<b>", $t(text), "</b>");
}

export function List({ items, label }: { items: string[]; label: string }, $ctx: RenderContext, $load?: string, $own?: string, $got = true, $data = $island("auto")) {
  $ctx.used($file);
  return (
    $h("<ul", $a("aria-label", label), $own === undefined ? $late($ctx, "fysw", $load, $own) : $c($ctx, "fysw", $file, [items], [94], $load, $data), $own ?? "", ">", $d($data, $rows($ctx, $file, 194, 349, "fysw0", items, (item) => (
        $row(item, $h("<li>", $m([$own === undefined ? "" : " data-r=\"fysw1\""], $k(Item, { text: item })), $b($ctx, $file, "11:12", (item === "b") ? 0 : 1, [{ marker: "fysw2", last: 2, name: "i", start: 297, end: 310, html: ($on) => $h("<i>second</i>") }, { marker: "fysw3", last: 3, name: "u", start: 313, end: 325, html: ($on) => $h("<u>other</u>") }], true, $own === undefined), "</li>"))
      ), $own === undefined ? undefined : $h("<li>", $m([$own === undefined ? "" : " data-r=\"fysw1\""], (($file: string) => ($ctx.used($file), $h("<b> </b>")))("input.tsx")), $b($ctx, $file, "11:12", -1, [{ marker: "fysw2", last: 2, name: "i", start: 297, end: 310, html: () => $h("<i>second</i>") }, { marker: "fysw3", last: 3, name: "u", start: 313, end: 325, html: () => $h("<u>other</u>") }], true, $own === undefined), "</li>"), [], false, "8:8")), "</ul>")
  );
}

export function Marked({ films, year }: { films: { id: number; year: number }[]; year: number }, $ctx: RenderContext, $load?: string, $own?: string, $got = true, $data = $island("always")) {
  $ctx.used($file);
  return (
    $h("<ol", $own === undefined ? $late($ctx, "dwtc", $load, $own) : $c($ctx, "dwtc", $file, [year, $pick(films, {"year":true}, true)], [401, 495], $load, $data), $own ?? "", ">", $d($data, $list($ctx, $file, 495, 654, $own === undefined ? undefined : $data, 0, films, films.filter((film) => film.year > year), (film) => (
        $row(film.id, $h("<li", $a("title", String(film.year + year)), $own === undefined ? "" : " data-r=\"dwtc0\"", $own === undefined ? "" : $v($ctx, "n", $file, [film?.year ?? null], [592]), ">", $t(film.id), "</li>"))
      ))), "</ol>")
  );
}

const films = [
  { id: 1, year: 1990 },
  { id: 2, year: 2010 },
];

export function Demo($props: unknown, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  let items = ["a"];
  let year = 2000;
  return (
    $h("<div", $c($ctx, "mvoz", $file, [], [], $load), "><button type=\"button\" data-r=\"mvoz0\">Add</button>", $k(List, { items: items, label: "Moving" }, undefined, " data-o=\"mvoz1\""), $k(Marked, { films: films, year: year }, undefined, " data-o=\"mvoz2\""), "</div>")
  );
}

export default function Page($props: unknown, $ctx: RenderContext) {
  $ctx.used($file);
  return (
    $h("<main>", $k(List, { items: ["a", "b"], label: "Fixed" }), $k(Marked, { films: films, year: 2000 }), $k(Demo, {}), "</main>")
  );
}
