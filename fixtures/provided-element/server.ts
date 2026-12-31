import { $a, $c, $d, $get, $h, $island, $k, $p, $t, $x, type RenderContext } from "statosphere/render";
import type { Children } from "statosphere";
const $file = "input.tsx";

const Tabs = $x("Tabs", "dyurzr");
const Level = $x("Level", undefined, 1);

export function TabGroup({ first, children }: { first: string; children: Children }, $ctx: RenderContext, $load?: string, $own?: string, $got = true, $data = $island("auto")) {
  $ctx.used($file);
  let tab = first;
  return (
    $h($p($ctx, Level, 2, $h($p($ctx, Tabs, { tab }, $h("<section class=\"tabs\"", $a("data-tab", tab), $c($ctx, "uokf", $file, [tab, first], [227, 415], $load, $data), " data-x=\"dyurzr\">", $d($data, "<button type=\"button\" data-r=\"uokf0\">Reset</button>", $t(children)), "</section>"), $file, "10:8")), $file, "9:6"))
  );
}

export function Tab({ name }: { name: string }, $ctx: RenderContext, $load?: string, $own?: string, $got = true, $data = $island("auto")) {
  $ctx.used($file);
  const tabs = $get($ctx, Tabs, $file, 596, 606, "21:16", "tab");
  return $h("<button type=\"button\"", $a("aria-selected", tabs.tab === name), $own === "" ? "" : $c($ctx, "olbh", $file, [name], [667], $load, $data), ">", $d($data, $t(name)), "</button>");
}

export default function Page($props: unknown, $ctx: RenderContext) {
  $ctx.used($file);
  return (
    $h("<main>", $k(TabGroup, { first: "one", children: $h($k(Tab, { name: "one" }), $k(Tab, { name: "two" })) }), "</main>")
  );
}
