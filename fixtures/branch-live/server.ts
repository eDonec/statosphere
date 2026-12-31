import { $a, $b, $c, $h, $k, $shows, $t, type RenderContext } from "statosphere/render";
import type { Children } from "statosphere";
const $file = "input.tsx";

interface User {
  name: string;
}

function Card({ name, visits }: { name: string; visits: number }, $ctx: RenderContext, $load?: string, $own?: string, $got = true) {
  $ctx.used($file), $shows($ctx, $got);
  let open = false;
  const label = $got ? name.toUpperCase() : null;
  return (
    $h("<article", $c($ctx, "sljv", $file, [$got & 4 ? null : visits], [104], $load), $own ?? "", "><h2", $a("title", $got ? name.trim() : null), " data-r=\"sljv0\">", $t($got ? label : null), "</h2><button data-r=\"sljv1\">", $t(open ? "Less" : "More"), "</button>", $b($ctx, $file, "14:8", -1, [{ marker: "sljv2", last: 3, name: "p", start: 386, end: 419, html: () => $h("<p data-r=\"sljv2\"><span data-r=\"sljv3\"></span> visits</p>") }], false, false, true), "</article>")
  );
}

function Panel({ children }: { children: Children }, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  let hits = 0;
  return (
    $h("<div", $c($ctx, "rtlw", $file, [], [], $load), "><button data-r=\"rtlw0\">", $t(hits), "</button>", $t(children), "</div>")
  );
}

export function Account($props: unknown, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  let user = null;
  let visits = 1;
  return (
    $h("<section", $c($ctx, "ucmu", $file, [], [], $load), "><button data-r=\"ucmu0\">Sign in</button><button data-r=\"ucmu1\">Visit</button>", $b($ctx, $file, "36:8", 1, [{ marker: "ucmu2", last: 2, name: "Card", start: 903, end: 944, html: () => $h($k(Card, { name: null, visits: null }, undefined, " data-r=\"ucmu2\"", false)) }, { marker: "ucmu3", last: 3, name: "i", start: 947, end: 960, html: () => $h("<i data-r=\"ucmu3\">Nobody</i>") }]), $b($ctx, $file, "37:8", -1, [{ marker: "ucmu4", last: 5, name: "div", start: 983, end: 1024, html: () => $h("<div data-r=\"ucmu4\">", $k(Panel, { children: $h("<b data-r=\"ucmu5\"></b>") }), "</div>") }]), "</section>")
  );
}

export default function Page($props: unknown, $ctx: RenderContext) {
  $ctx.used($file);
  return (
    $h("<main>", $k(Account, {}), "</main>")
  );
}
