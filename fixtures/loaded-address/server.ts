import { $c, $d, $h, $island, $k, $maybe, $url, type RenderContext } from "statosphere/render";
const $file = "input.tsx";
export function Media({ sizes, plan }: { sizes: number[]; plan: string | undefined }, $ctx: RenderContext, $load?: string, $own?: string, $got = true, $data = $island("auto")) {
  $ctx.used($file);
  let step = 0;
  return (
    $h("<section", $own === "" ? "" : $c($ctx, "qooh", $file, [$maybe(plan), sizes?.length ?? null], [323, 362], $load, $data), ">", $d($data, "<button type=\"button\"", $own === "" ? "" : " data-r=\"qooh0\"", ">Next</button><iframe title=\"Plan\"", $url("src", step > 1 ? undefined : "/plan.html", "iframe"), $own === "" ? "" : " data-r=\"qooh1\"", "></iframe><iframe title=\"Given\"", $url("src", step > 0 ? plan : null, "iframe"), $own === "" ? "" : " data-r=\"qooh2\"", "></iframe><img alt=\"\"", $url("src", sizes.length + step, "img"), $own === "" ? "" : " data-r=\"qooh3\"", "><object", $url("data", step > 1 ? "/b.svg" : "/a.svg", "object"), $own === "" ? "" : " data-r=\"qooh4\"", ">Drawing</object><video", $url("poster", step > 1 ? "/b.png" : "/a.png", "video"), $own === "" ? "" : " data-r=\"qooh5\"", "></video><a", $url("href", step > 1 ? "/b" : "/a", "a"), $own === "" ? "" : " data-r=\"qooh6\"", ">Page</a>"), "</section>")
  );
}

export default function Page($props: unknown, $ctx: RenderContext) {
  $ctx.used($file);
  return $h("<main>", $k(Media, { sizes: [1, 2], plan: "/given.html" }), "</main>");
}
