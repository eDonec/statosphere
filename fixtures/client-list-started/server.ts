import { $a, $c, $d, $get, $h, $island, $k, $m, $o, $p, $reads, $row, $rows, $t, $x, type RenderContext } from "statosphere/render";
import { cart } from "./shop.ts";
const $file = "input.tsx";

export const Size = $x("Size", "xbryux");

export function Clock({ every = 1000, label }: { every?: number; label: string }, $ctx: RenderContext, $load?: string, $own?: string) {
  $ctx.used($file);
  let ticks = 0;
  
  return $h("<b", $a("title", label), $own === "" ? "" : $c($ctx, "snpj", $file, [every], [276], $load), ">", $t(ticks), "</b>");
}

export function Stock(props: { id: string }, $ctx: RenderContext, $load?: string, $own?: string) {
  $ctx.used($file);
  const stock = { value: 0, loading: false, error: undefined, refresh() {} };
  return $h("<i", $a("aria-busy", stock.loading), $own === "" ? "" : $c($ctx, "fovf", $file, [props?.id ?? null], [476], $load), ">", $t(stock.value), "</i>");
}

export function Line({ id }: { id: string }, $ctx: RenderContext, $load?: string, $own?: string, $got = true, $data = $island("auto")) {
  $ctx.used($file);
  const line = cart.lines.find((entry) => entry.id === id)!;
  return (
    $h("<p", $own === "" ? "" : $c($ctx, "zgqo", $file, [id], [730], $load, $data), ">", $d($data, "<span", $own === "" ? "" : " data-r=\"zgqo0\"", ">", $t(line.name), "</span><button type=\"button\"", $own === "" ? "" : " data-r=\"zgqo1\"", ">Remove</button>"), "</p>")
  );
}

export function Sized({ name }: { name: string }, $ctx: RenderContext, $load?: string, $own?: string) {
  $ctx.used($file);
  const config = $get($ctx, Size, $file, 994, 1004, "30:18", "size");
  return $h("<button type=\"button\"", $own === "" ? "" : $c($ctx, "ouxm", $file, [name], [1067], $load), ">", $t(`${name} ${config.size}`), "</button>");
}

export function Hello($props: unknown, $ctx: RenderContext, $load?: string, $own?: string) {
  $ctx.used($file);
  
  return $h("<em", $own === "" ? "" : $c($ctx, "nfgq", $file, [], [], $load), ">Hello</em>");
}

export function Rows($props: unknown, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  let ids = ["a"];
  return (
    $h("<div", $c($ctx, "rkjr", $file, [], [], $load), "><button type=\"button\" data-r=\"rkjr0\">Clear</button><ul>", $rows($ctx, $file, 1425, 1610, "rkjr1", ids, (id) => (
          $row(id, $h("<li>", $m([" data-r=\"rkjr2\""], $k(Clock, { label: id }, undefined, "")), $m([" data-r=\"rkjr3\""], $k(Stock, { id: id }, undefined, "")), $m([" data-r=\"rkjr4\""], $k(Sized, { name: id }, undefined, "")), $m([" data-r=\"rkjr5\""], $k(Hello, {}, undefined, "")), "</li>"))
        ), $h("<li>", $m([" data-r=\"rkjr2\""], (($file: string) => ($ctx.used($file), $h("<b> </b>")))("input.tsx")), $m([" data-r=\"rkjr3\""], (($file: string) => ($ctx.used($file), $h("<i> </i>")))("input.tsx")), $m([" data-r=\"rkjr4\""], (($file: string) => ($ctx.used($file), $h("<button type=\"button\"> </button>")))("input.tsx")), $m([" data-r=\"rkjr5\""], (($file: string) => ($ctx.used($file), $h("<em>Hello</em>")))("input.tsx")), "</li>"), [], false, "48:10"), "</ul></div>")
  );
}

export function Lines($props: unknown, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  return (
    $h("<ol", $c($ctx, "trre", $file, [], [], $load), ">", $rows($ctx, $file, 1696, 1804, "trre0", cart.lines, (line) => (
        $row(line.id, $h("<li>", $m([" data-r=\"trre1\""], $k(Line, { id: line.id }, undefined, "")), "</li>"))
      ), $h("<li>", $m([" data-r=\"trre1\""], (($file: string) => ($ctx.used($file), $h("<p><span> </span><button type=\"button\">Remove</button></p>")))("input.tsx")), "</li>"), [], false, "64:8"), "</ol>")
  );
}

export default function Shop($props: unknown, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  let size = "m";
  return (
    $o([Size], $h("<section", $c($ctx, "ynor", $file, [], [], $load), " data-x=\"xbryux\">", $p($ctx, Size, { size }, $h($k(Rows, {})), $file, "77:8"), $k(Lines, {}), "</section>"))
  );
}

$reads($file, () => ({ cart }));