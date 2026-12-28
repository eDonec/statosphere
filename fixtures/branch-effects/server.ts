import { $b, $c, $h, $k, $t, type RenderContext } from "statosphere/render";
const $file = "input.tsx";
export function Lock($props: unknown, $ctx: RenderContext, $load?: string, $own?: string) {
  $ctx.used($file);
  
  return $h("<p", $own === "" ? "" : $c($ctx, "venc", $file, [], [], $load), ">Locked</p>");
}

export function Clock({ step }: { step: number }, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  let ticks = 0;
  const latest = { value: undefined, loading: false, error: undefined, refresh() {} };
  
  
  return (
    $h("<p", $c($ctx, "snpj", $file, [step], [304], $load), "><span data-r=\"snpj0\">", $t(ticks), "</span> of <span data-r=\"snpj1\">", $t(latest.value ?? 0), "</span></p>")
  );
}

export function Dialog($props: unknown, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  let open = false;
  return (
    $h("<section", $c($ctx, "stji", $file, [], [], $load), "><button data-r=\"stji0\">Toggle</button>", $b($ctx, $file, "33:8", -1, [{ marker: "stji1", last: 1, name: "div", start: 733, end: 801, html: () => $h("<div data-r=\"stji1\">", $k(Lock, {}), $k(Clock, { step: 2 }), "</div>") }]), "</section>")
  );
}

export default function Page($props: unknown, $ctx: RenderContext) {
  $ctx.used($file);
  return (
    $h("<main>", $k(Dialog, {}), "</main>")
  );
}
