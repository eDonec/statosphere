import { $c, $d, $h, $island, $k, $late, $reads, $row, $rows, $use, type RenderContext } from "statosphere/render";
import popover from "./popover.client.ts";
const $file = "input.tsx";

function Popup({ open, side }: { open: boolean; side: string }, $ctx: RenderContext, $load?: string, $own?: string, $got = true, $data = $island("auto")) {
  $ctx.used($file);
  let first = $got ? open : undefined;
  return (
    $h("<div", $own === undefined ? $late($ctx, "yvon", $load, $own) : $c($ctx, "yvon", $file, [$got ? [first] : null, side], [131, 201], $load, $data), $own ?? "", ">", $d($data, "<p", $own === undefined ? "" : " data-r=\"yvon0\"", $use($ctx, popover.with($got ? { open: first, side } : null, $load, $got), $file, 168, "7:10"), ">What the row holds</p>"), "</div>")
  );
}

function Rows($props: unknown, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  let rows = [{ id: 1, open: true }];
  return (
    $h("<section", $c($ctx, "rkjr", $file, [], [], $load), "><button type=\"button\" data-r=\"rkjr0\">Add</button><ul>", $rows($ctx, $file, 491, 614, "rkjr1", rows, (row) => (
          $row(row.id, $h("<li>", $k(Popup, { open: row.open, side: "top" }, undefined, " data-o=\"rkjr2\""), "</li>"))
        ), $h("<li>", $k(Popup, { open: null, side: "top" }, undefined, " data-o=\"rkjr2\"", false), "</li>"), [], false, "20:10"), "</ul></section>")
  );
}

export default function Page($props: unknown, $ctx: RenderContext) {
  $ctx.used($file);
  return $h($k(Rows, {}));
}

$reads($file, () => ({ popover }));