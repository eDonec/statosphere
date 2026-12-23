import { $a, $c, $get, $h, $k, $p, $t, $x, type RenderContext } from "statosphere/render";
import type { Children } from "statosphere";
const $file = "input.tsx";

interface Strings {
  copyright: string;
  more: string;
  less: string;
}

export const Site = $x("Site", undefined);
const Depth = $x("Depth", undefined, 0);

function Section({ title, children }: { title: string; children: Children }, $ctx: RenderContext) {
  $ctx.used($file);
  const depth = $get($ctx, Depth, $file, 315, 326, "13:17");
  return (
    $h("<section", $a("data-depth", depth), "><h2>", $t(title), "</h2>", $p($ctx, Depth, depth + 1, $h($t(children)), $file, "17:8"), "</section>")
  );
}

function Footer($props: unknown, $ctx: RenderContext) {
  $ctx.used($file);
  const { strings } = $get($ctx, Site, $file, 528, 538, "23:23");
  return $h("<footer>", $t(strings.copyright), "</footer>");
}

async function Late($props: unknown, $ctx: RenderContext) {
  $ctx.used($file);
  await new Promise((done) => setTimeout(done, 5));
  const { locale } = $get($ctx, Site, $file, 687, 697, "29:22");
  return $h("<p>", $t(locale), "</p>");
}

function Toggle($props: unknown, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  const { strings } = $get($ctx, Site, $file, 770, 780, "34:23");
  const site = $get($ctx, Site, $file, 797, 807, "35:16");
  let open = false;
  return (
    $h("<button type=\"button\"", $a("title", site.locale), $c($ctx, "kfyh", $file, [strings?.less ?? null, strings?.more ?? null, site?.locale ?? null], [940, 958, 975], $load), ">", $t(open ? strings.less : `${strings.more} (${site.locale})`), "</button>")
  );
}

function Shell({ children }: { children: Children }, $ctx: RenderContext) {
  $ctx.used($file);
  const strings: Strings = { copyright: "Tous droits réservés", more: "Plus", less: "Moins" };
  return (
    $h($p($ctx, Site, { locale: "fr", strings }, $h($t(children), $k(Footer, {})), $file, "47:6"))
  );
}

export default function Page($props: unknown, $ctx: RenderContext) {
  $ctx.used($file);
  return (
    $h("<main>", $k(Shell, { children: $h($k(Section, { title: "Outer", children: $h($k(Section, { title: "Inner", children: $h($k(Late, {})) })) }), $k(Toggle, {}), $p($ctx, Site, { locale: "en", strings: { copyright: "All rights reserved", more: "More", less: "Less" } }, $h($k(Footer, {})), $file, "64:10")) }), "</main>")
  );
}
