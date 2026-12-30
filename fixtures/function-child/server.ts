import { $a, $b, $both, $c, $get, $h, $k, $late, $o, $p, $rests, $t, $x, type RenderContext } from "statosphere/render";
import type { Children } from "statosphere";
const $file = "input.tsx";

const Bar = $x("Bar", "qfqaof", { value: 0 });

function Progress({ value, children }: { value: number; children: Children }, $ctx: RenderContext, $load?: string, $own?: string) {
  $ctx.used($file);
  return (
    $o([Bar], $h("<div", $own === undefined ? $late($ctx, "tfay", $load, $own) : $c($ctx, "tfay", $file, [value], [122], $load), $own === undefined ? "" : " data-x=\"qfqaof\"", $own ?? "", ">", $p($ctx, Bar, { value }, $h($t(children)), $file, "8:8", $own === undefined), "</div>"))
  );
}

function ProgressValue({ look, children }: { look?: string; children?: (value: number) => Children }, $ctx: RenderContext, $load?: string, $own?: string, $got = true, $still = $own === undefined && $rests($ctx, Bar)) {
  $ctx.used($file);
  const bar = $get($ctx, Bar, $file, 404, 413, "14:15", "value");
  return (
    $h("<span class=\"value\"", $a("title", look), $still ? $late($ctx, "kojt", $load, $own) : $c($ctx, "kojt", $file, [(children) ? 1 : 0, $rests($ctx, Bar) ? { value: bar?.value } : null], [471, 491], $load), $own ?? "", ">", $t(children ? ($rests($ctx, Bar) ? children(bar.value) : $both($ctx, $file, 482, 501, "children", "bar.value")) : bar.value), "</span>")
  );
}

function Share({ value, children }: { value: number; children?: (value: string) => Children }, $ctx: RenderContext, $load?: string, $own?: string) {
  $ctx.used($file);
  const text = `${value}%`;
  return $h("<b", $own === undefined ? $late($ctx, "jxha", $load, $own) : $c($ctx, "jxha", $file, [(!children) ? 0 : 1], [683], $load), $own ?? "", ">", $t(!children ? text : children(text)), "</b>");
}

export default function App($props: unknown, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  let sent = 10;
  return (
    $h("<section", $c($ctx, "ynor", $file, [], [], $load), "><button type=\"button\" data-r=\"ynor0\">More</button>", $k(Progress, { value: sent, children: $h($k(ProgressValue, { look: `sent ${sent}` }, undefined, " data-o=\"ynor2\"")) }, undefined, " data-o=\"ynor1\""), $k(Progress, { value: 50, children: $h($k(ProgressValue, { look: `beside ${sent}`, children: (value) => `${value} of 100` }, undefined, " data-o=\"ynor3\"")) }), $k(Share, { value: sent }, undefined, " data-o=\"ynor4\""), $b($ctx, $file, "41:8", -1, [{ marker: "ynor5", last: 5, name: "p", start: 1190, end: 1269, html: () => $h("<p data-r=\"ynor5\">", $k(Share, { value: 5, children: (text) => `about ${text}` }), "</p>") }]), "</section>")
  );
}
