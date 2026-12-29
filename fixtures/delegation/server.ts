import { $a, $c, $d, $h, $island, $k, $t, type RenderContext } from "statosphere/render";
const $file = "input.tsx";
export function Events({ label }: { label: string }, $ctx: RenderContext, $load?: string, $own?: string, $got = true, $data = $island("auto")) {
  $ctx.used($file);
  let n = 0;
  let last = "none";

  function bump() {
    n += 1;
  }
  const describe = (value: number) => `${label}: ${value}`;
  const initial = describe(0);

  return (
    $h("<div class=\"events\"", $c($ctx, "vowp", $file, [label], [183], $load, $data), ">", $d($data, "<output data-r=\"vowp0\">", $t(describe(n)), "</output><small>", $t(initial), "</small><p data-r=\"vowp1\">", $t(last), "</p><button data-r=\"vowp2\">reset</button><input data-r=\"vowp3\"><button data-r=\"vowp4\">+</button><button title=\"minus\" data-r=\"vowp5\">-</button><button data-r=\"vowp6\">plain</button><section data-r=\"vowp7\"><button data-r=\"vowp8\">inner</button></section><label data-r=\"vowp9\">capture</label><button data-r=\"vowp10\">bump</button><input data-r=\"vowp11\">"), "</div>")
  );
}

export function Toggle($props: unknown, $ctx: RenderContext, $load?: string, $own?: string) {
  $ctx.used($file);
  let on = false;

  return $h("<button", $a("aria-pressed", on), $own === "" ? "" : $c($ctx, "kfyh", $file, [], [], $load), ">toggle</button>");
}

export default function Page($props: unknown, $ctx: RenderContext) {
  $ctx.used($file);
  return (
    $h("<main>", $k(Events, { label: "n" }), $k(Toggle, {}), "</main>")
  );
}
