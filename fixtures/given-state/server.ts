import { $a, $c, $e, $get, $given, $h, $held, $k, $late, $n, $named, $o, $p, $shows, $t, $takes, $which, $x, type RenderContext } from "statosphere/render";
import type { Children } from "statosphere";
const $file = "input.tsx";

interface Given {
  payload: string | null;
  onReset?: () => void;
}

const Size = $x("Size", "xbryux");

function Popup({ children }: { children?: Children | ((given: Given) => Children) }, $ctx: RenderContext, $load?: string, $own?: string) {
  $ctx.used($file);
  let payload = null;
  return (
    ($which(typeof children === "function" ? children : "", ["input.tsx#Page$children", ""], $file, "13:5", ["Popup", "children", 443, 497]) === 0 ? $h("<div", $c($ctx, "jcgf", $file, [], [], $load), "><button type=\"button\" data-r=\"jcgf0\">One</button><section>", $t(typeof children === "function" ? $h($k($held(children, $file, 443, "15:50"), { payload: payload, onReset: $given }, undefined, " data-o=\"jcgf1\"")) : children), "</section></div>") : $h("<div", $own === "" ? "" : $c($ctx, "scaf", $file, [], [], $load), "><button type=\"button\"", $own === "" ? "" : " data-r=\"scaf0\"", ">One</button><section>", $t(typeof children === "function" ? $h($e($n(children, [""], $file, "15:50"), $a("payload", payload), ">")) : children), "</section></div>"))
  );
}

function Late({ render }: { render: (given: { step: number }) => JSX.Element }, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  let step = 1;
  return ($which(render, ["input.tsx#renderStep"], $file, "22:10", ["Late", "render", 686, 702]), $h("<p", $c($ctx, "hlin", $file, [], [], $load), ">", $t($h($k($held(render, $file, 686, "22:42"), { step: step }, undefined, " data-o=\"hlin0\""))), "</p>"));
}

function Sizes({ children }: { children: Children }, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  let size = "m";
  return (
    $o([Size], $h("<div", $c($ctx, "xgcg", $file, [], [], $load), " data-x=\"xbryux\">", $p($ctx, Size, { size }, $h($t(children)), $file, "29:8"), "</div>"))
  );
}

const renderStep = $named(({ step }: { step: number }, $ctx: RenderContext, $load?: string, $own?: string) => ($ctx.used($file), $h("<b", $own === undefined ? $late($ctx, "bmkp", $load, $own) : $c($ctx, "bmkp", $file, [], [], $load), $own ?? "", ">", $t(step), "</b>")), "input.tsx#renderStep");

export default function Page({ label = "Chosen" }: { label?: string }, $ctx: RenderContext, $load?: string, $own?: string) {
  $ctx.used($file);
  return (
    $h("<main", $own === undefined ? $late($ctx, "ynor", $load, $own) : $c($ctx, "ynor", $file, [], [], $load), $own ?? "", ">", $k(Sizes, { children: $h($k(Popup, { children: (($outer: RenderContext) => $named(({ payload, onReset }, $ctx: RenderContext = $outer, $load?: string, $own?: string, $got = true) => {
            $ctx.used($file), $shows($ctx, $got), $takes({ onReset: onReset }, $file, 1132);
            const context = $get($ctx, Size, $file, 1187, 1197, "42:29");
            const id = $ctx.id();
            return (
              $h("<form", $a("class", context.size), $c($ctx, "oxcw", $file, [], [], $load), $own ?? "", "><label", $a("for", id), ">", $t(label), " <span data-r=\"oxcw0\">", $t($got ? payload ?? "none" : null), "</span></label><input", $a("id", id), "><button type=\"button\" data-r=\"oxcw1\">Reset</button></form>")
            );
          }, "input.tsx#Page$children"))($ctx) })) }), $k(Popup, { children: $h("<i>Plain</i>") }), $k(Late, { render: renderStep }), "</main>")
  );
}
