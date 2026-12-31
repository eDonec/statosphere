import { $a, $c, $get, $h, $k, $late, $o, $p, $rests, $t, $x, type RenderContext } from "statosphere/render";
import type { Children } from "statosphere";
const $file = "input.tsx";

export const Bar = $x("Bar", "qfqaof", { value: 0, max: 100 });
export const Share = $x("Share", "jxhakv", { percent: 0 });

export function Progress({ value, max = 100, children }: { value: number; max?: number; children: Children }, $ctx: RenderContext, $load?: string, $own?: string) {
  $ctx.used($file);
  return (
    $o([Bar], $h("<div role=\"progressbar\"", $a("aria-valuenow", value), $own === undefined ? $late($ctx, "tfay", $load, $own) : $c($ctx, "tfay", $file, [value], [227], $load), $own === undefined ? "" : " data-x=\"qfqaof\"", $own ?? "", ">", $p($ctx, Bar, { value, max }, $h($t(children)), $file, "9:8", $own === undefined), "</div>"))
  );
}

export function Percent({ children }: { children: Children }, $ctx: RenderContext, $load?: string, $own?: string, $got = true, $still = $rests($ctx, Bar)) {
  $ctx.used($file);
  const bar = $get($ctx, Bar, $file, 540, 549, "15:15");
  return (
    $o([Share], $h("<p", $still ? $late($ctx, "orhe", $load, $own) : $c($ctx, "orhe", $file, [bar?.max ?? null], [623], $load), $still ? "" : " data-x=\"jxhakv\"", ">", $p($ctx, Share, { percent: (bar.value / bar.max) * 100 }, $h($t(children)), $file, "18:8", $still), "</p>"))
  );
}

export function Value($props: unknown, $ctx: RenderContext, $load?: string, $own?: string, $got = true, $still = $rests($ctx, Share)) {
  $ctx.used($file);
  const share = $get($ctx, Share, $file, 728, 739, "24:17", "percent");
  return $h("<span", $still ? $late($ctx, "oxqo", $load, $own) : $c($ctx, "oxqo", $file, [], [], $load), ">", $t(share.percent), "</span>");
}

export function Log($props: unknown, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  const bar = $get($ctx, Bar, $file, 821, 830, "29:15");
  return (
    $h("<button type=\"button\"", $c($ctx, "egpt", $file, [$rests($ctx, Bar) ? { value: bar?.value } : null], [896], $load), ">Log</button>")
  );
}

export function Demo($props: unknown, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  let value = 13;
  return (
    $h("<section", $c($ctx, "mvoz", $file, [], [], $load), ">", $k(Progress, { value: value, children: $h($k(Percent, { children: $h($k(Value, {})) }), $k(Log, {})) }, undefined, " data-o=\"mvoz0\""), "<button type=\"button\" data-r=\"mvoz1\">Set</button></section>")
  );
}

export default function Page($props: unknown, $ctx: RenderContext) {
  $ctx.used($file);
  return (
    $h("<main>", $k(Demo, {}), $k(Progress, { value: 50, children: $h($k(Percent, { children: $h($k(Value, {})) }), $k(Log, {})) }), $k(Value, {}), "</main>")
  );
}
