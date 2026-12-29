import { $a, $c, $d, $h, $island, $k, $m, $row, $rows, $t, $u, type RenderContext } from "statosphere/render";
const $file = "input.tsx";
interface Line {
  id: string;
  name: string;
  cents: number;
  href: string;
}

const money = (cents: number): string => (cents / 100).toFixed(2);

function Price({ cents, currency = "EUR", strong }: { cents: number; currency?: string; strong?: boolean }, $ctx: RenderContext) {
  $ctx.used($file);
  return (
    $h("<span class=\"price\"", $a("data-strong", strong), "><small>", $t(currency), "</small><b", $a("style", { color: "red", width: `${cents}px` }), ">", $t(money(cents)), "</b></span>")
  );
}

const Mark = (props: { href: string }, $ctx: RenderContext) => ($ctx.used($file), (
  $h("<a class=\"mark\"", $u("href", props.href, $ctx, $file, 506, "a"), ">See</a>")
));

function Rule($props: unknown, $ctx: RenderContext) {
  $ctx.used($file);
  return $h("<hr class=\"rule\">");
}

export function Lines({ first }: { first: Line[] }, $ctx: RenderContext, $load?: string, $own?: string, $got = true, $data = $island("auto")) {
  $ctx.used($file);
  let lines = first;
  let currency = "EUR";
  return (
    $h("<div", $c($ctx, "trre", $file, [lines], [670], $load, $data), ">", $d($data, "<button type=\"button\" data-r=\"trre0\">Turn</button><ul>", $rows($ctx, $file, 876, 1104, "trre1", lines, (line) => (
          $row(line.id, $h("<li><span data-r=\"trre2\">", $t(line.name), "</span>", $m([" data-r=\"trre3\""], $k(Price, { strong: true, cents: line.cents, currency: currency })), $m([" data-r=\"trre4\""], $k(Mark, { href: line.href })), $k(Rule, {}), "</li>"))
        ), $h("<li><span data-r=\"trre2\"> </span>", $m([" data-r=\"trre3\""], (($file: string) => ($ctx.used($file), $h("<span class=\"price\"><small> </small><b", $a("style", {color: "red", width: null, }), "> </b></span>")))("input.tsx")), $m([" data-r=\"trre4\""], (($file: string) => ($ctx.used($file), $h("<a class=\"mark\">See</a>")))("input.tsx")), $k(Rule, {}), "</li>"), [], false, "38:10"), "</ul>"), "</div>")
  );
}

export default function Page($props: unknown, $ctx: RenderContext) {
  $ctx.used($file);
  return (
    $h("<main>", $k(Price, { cents: 5 }), $k(Lines, { first: [{ id: "a", name: "Mug", cents: 1250, href: "/mug/" }] }), "</main>")
  );
}
