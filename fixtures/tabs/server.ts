import { $a, $c, $h, $t, type RenderContext } from "statosphere/render";
const $file = "input.tsx";
interface Tab { label: string; body: string }

export function Tabs({ items }: { items: Tab[] }, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  let selected = 0;

  return (
    $h("<div class=\"tabs\"", $c($ctx, "dyur", $file, [], [], $load), "><div role=\"tablist\">", $t(items.map((item, i) => (
          $h("<button role=\"tab\"", $a("aria-selected", selected === i), $a("tabindex", selected === i ? 0 : -1), " data-r=\"dyur0\"", $a("data-i", i), ">", $t(item.label), "</button>")
        ))), "</div>", $t(items.map((item, i) => (
        $h("<section role=\"tabpanel\"", $a("hidden", selected !== i), " data-r=\"dyur1\"", $a("data-i", i), ">", $t(item.body), "</section>")
      ))), "</div>")
  );
}

export default function Page($props: unknown, $ctx: RenderContext) {
  $ctx.used($file);
  return (
    $h($t(Tabs({ items: [
        { label: "Build", body: "Pages are rendered to HTML at build time." },
        { label: "Ship", body: "Each interactive component ships one small script." },
        { label: "Host", body: "Any server that returns files will do." },
      ] }, $ctx)))
  );
}
