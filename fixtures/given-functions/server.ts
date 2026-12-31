import { $a, $c, $d, $get, $gives, $h, $island, $k, $late, $lend, $o, $p, $plain, $rests, $row, $rows, $shows, $t, $takes, $x, type RenderContext } from "statosphere/render";
import type { Children } from "statosphere";
const $file = "input.tsx";

interface Country {
  code: string;
  name: string;
}

type TextOf = (one: Country) => string;

const Root = $x("Root", "kknhmq");

function List({ picked, textOf, children }: { picked: string; textOf?: TextOf; children: Children }, $ctx: RenderContext, $load?: string, $own?: string) {
  $ctx.used($file), $takes({ textOf: textOf }, $file, 219, "List");
  return (
    $o([Root], $h("<div role=\"listbox\"", $own === undefined ? $late($ctx, "fysw", $load, $own) : $lend($ctx, "fysw", $load, $own, false, () => $c($ctx, "fysw", $file, [], [], $load)), $own === undefined ? "" : " data-x=\"kknhmq\"", $own ?? "", ">", $p($ctx, Root, { picked, textOf }, $h($t(children)), $file, "15:8", $own === undefined, true, ""), "</div>"))
  );
}

function Row({ value }: { value: Country }, $ctx: RenderContext, $load?: string, $own?: string, $got = true, $still = $own === undefined && $rests($ctx, Root)) {
  $ctx.used($file), $shows($ctx, $got);
  const { picked, textOf } = $get($ctx, Root, $file, 513, 523, "21:30", "textOf");
  return (
    $h("<div role=\"option\"", $a("aria-selected", $got ? value.code === picked : null), $still ? $late($ctx, "nnvj", $load, $own) : $c($ctx, "nnvj", $file, [$got & 2 ? null : value, picked, $rests($ctx, Root, true) ? { textOf: $plain($ctx, textOf, $file, 614, "Root", "textOf", "`<Root.Provider value={…}>` in given-functions/input.tsx:15:7, which takes the handler from `<List textOf={…}>` in given-functions/input.tsx:53:7") } : null], [453, 589, 605], $load), $own ?? "", ">", $t($got ? textOf ? textOf(value) : value.code : null), "</div>")
  );
}

function Badge({ value, textOf }: { value: Country; textOf?: TextOf }, $ctx: RenderContext, $load?: string, $own?: string) {
  $ctx.used($file), $own === undefined || $takes({ textOf: textOf }, $file, 676, "Badge");
  return $h("<b", $own === undefined ? $late($ctx, "wgdd", $load, $own) : $lend($ctx, "wgdd", $load, $own, false, () => $c($ctx, "wgdd", $file, [], [], $load)), $own ?? "", ">", $t(textOf ? textOf(value) : value.code), "</b>");
}

function Still({ value, textOf }: { value: Country; textOf: TextOf }, $ctx: RenderContext) {
  $ctx.used($file);
  return $h("<i>", $t(textOf(value)), "</i>");
}

const upper = (one: Country): string => one.name.toUpperCase();

export default function Page({ mark = "- " }: { mark?: string }, $ctx: RenderContext, $load?: string, $own?: string, $got = true, $data = $island("auto")) {
  $ctx.used($file);
  let rows = [{ code: "US", name: "United States" }];
  let first = { code: "CA", name: "Canada" };
  return (
    $h("<section", $c($ctx, "ynor", $file, [mark], [1407], $load, $data), ">", $d($data, "<button type=\"button\" data-r=\"ynor0\">Add</button>", $k(List, { picked: "US", textOf: $gives((one) => mark + one.name), children: $h($rows($ctx, $file, 1434, 1509, "ynor2", rows, (one) => (
          $row(one.code, $h($k(Row, { value: one }, undefined, " data-o=\"ynor3\"")))
        ), $h($k(Row, { value: null }, undefined, " data-o=\"ynor3\"", false)), [], false, "54:10")) }, undefined, " data-o=\"ynor1\""), $k(Badge, { value: first, textOf: $gives(upper) }, undefined, " data-o=\"ynor4\""), $k(Badge, { value: first }, undefined, " data-o=\"ynor5\""), $k(Still, { value: { code: "DE", name: "Germany" }, textOf: upper })), "</section>")
  );
}
