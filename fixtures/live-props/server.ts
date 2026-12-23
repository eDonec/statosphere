import { $a, $b, $c, $d, $h, $island, $k, $t, $v, type RenderContext } from "statosphere/render";
import type { Live } from "statosphere";
const $file = "input.tsx";

export function Badge({ count, label }: { count: Live<number>; label: string }, $ctx: RenderContext, $load?: string, $own?: string) {
  $ctx.used($file);
  return (
    $h("<span class=\"badge\"", $a("hidden", count === 0), $a("aria-label", label), $own === undefined ? "" : $c($ctx, "wgdd", $file, [], [], $load), $own ?? "", ">", $t(count), "</span>")
  );
}

export function Stepper({ max }: { max: number }, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  let count = 0;
  return (
    $h("<div class=\"stepper\"", $c($ctx, "hpkl", $file, [max], [420], $load), "><button type=\"button\" data-r=\"hpkl0\">Add</button>", $k(Badge, { count: count, label: "Items" }, undefined, " data-o=\"hpkl1\""), "</div>")
  );
}

export function Meter(props: { value: Live<number>; unit: Live<string> }, $ctx: RenderContext, $load?: string, $own?: string, $data = $island("auto")) {
  $ctx.used($file);
  let open = false;
  
  return (
    $h("<div", $c($ctx, "dxjp", $file, [props.value, props.unit], [665, 679], $load, $data), $own ?? "", ">", $d($data, "<button type=\"button\" data-r=\"dxjp0\">", $t(props.value), "</button>", $b($ctx, $file, "33:8", -1, [{ marker: "dxjp1", last: 1, name: "b", start: 832, end: 856, html: () => $h("<b data-r=\"dxjp1\"></b>") }])), "</div>")
  );
}

export function Meters($props: unknown, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  let size = 1;
  return (
    $h("<section", $c($ctx, "uaqi", $file, [], [], $load), "><button type=\"button\" data-r=\"uaqi0\">More</button>", $t(["a", "b"].map((name) => (
        $h($k(Meter, { value: size + name.length, unit: "px" }, undefined, " data-o=\"uaqi1\"" + $v($ctx, "n", $file, [name?.length ?? null], [1104])))
      ))), "</section>")
  );
}

export default function Page($props: unknown, $ctx: RenderContext) {
  $ctx.used($file);
  return (
    $h("<main>", $k(Stepper, { max: 3 }), $k(Meters, {}), "</main>")
  );
}
