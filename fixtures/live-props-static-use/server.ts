import { $a, $c, $h, $k, $l, $late, $t, type RenderContext } from "statosphere/render";
const $file = "input.tsx";
export function Amount({ count, label }: { count: number; label: string }, $ctx: RenderContext, $load?: string, $own?: string) {
  $ctx.used($file);
  return (
    $h("<span class=\"amount\"", $a("hidden", count === 0), $a("aria-label", label), $own === undefined ? $late($ctx, "hmiy", $load, $own) : $c($ctx, "hmiy", $file, [], [], $load), $own ?? "", ">", $t(count), "</span>")
  );
}

export function Total({ count, note }: { count: number; note: string }, $ctx: RenderContext, $load?: string, $own?: string) {
  $ctx.used($file);
  return (
    $h("<p", $a("title", note), $own === undefined ? $late($ctx, "znrc", $load, $own) : $c($ctx, "znrc", $file, [], [], $load), $own ?? "", ">", $k(Amount, { count: count * 2, label: note }, undefined, $own === undefined ? undefined : " data-o=\"znrc0\""), "</p>")
  );
}

export function Stepper($props: unknown, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  let count = 1;
  return (
    $h("<div", $c($ctx, "hpkl", $file, [], [], $load), "><button type=\"button\" data-r=\"hpkl0\">Add</button>", $k(Total, { count: count, note: "Live" }, undefined, " data-o=\"hpkl1\""), "</div>")
  );
}

export default function Page($props: unknown, $ctx: RenderContext) {
  $ctx.used($file);
  return (
    $h("<main>", $k(Amount, { count: 3, label: "New" }), $k(Amount, { count: 0, label: "Old" }, $l("visible", $file, "33:37"), undefined, undefined, undefined, [$file, 675, 722]), $k(Total, { count: 4, note: "Fixed" }), $k(Stepper, {}), "</main>")
  );
}
