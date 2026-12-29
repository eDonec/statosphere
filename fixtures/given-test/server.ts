import { $a, $c, $h, $k, $late, $t, type RenderContext } from "statosphere/render";
const $file = "input.tsx";
function Panel({ open, defaultOpen = false, title }: { open?: boolean; defaultOpen?: boolean; title: string }, $ctx: RenderContext, $load?: string, $own?: string) {
  $ctx.used($file);
  return (
    $h("<details", $a("open", open ?? defaultOpen), $a("data-controlled", open !== undefined), $a("data-start", open === undefined && defaultOpen), $own === undefined ? $late($ctx, "rtlw", $load, $own) : $c($ctx, "rtlw", $file, [defaultOpen], [151], $load), $own ?? "", "><summary>", $t(title), "</summary></details>")
  );
}

function Controlled($props: unknown, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  let open = false;
  return (
    $h("<section", $c($ctx, "ksmy", $file, [], [], $load), "><button type=\"button\" data-r=\"ksmy0\">Toggle</button>", $k(Panel, { open: open, title: "held" }, undefined, " data-o=\"ksmy1\""), "</section>")
  );
}

export default function Page($props: unknown, $ctx: RenderContext) {
  $ctx.used($file);
  return (
    $h("<main>", $k(Controlled, {}), $k(Panel, { defaultOpen: true, title: "free" }), "</main>")
  );
}
