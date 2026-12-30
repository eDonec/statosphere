import { $a, $at, $f, $get, $h, $head, $held, $holds, $k, $p, $r, $s, $t, $u, $w, $x, $y, type RenderContext } from "statosphere/render";
import { Head } from "statosphere";
const $file = "input.tsx";

interface Item {
  id: string;
  href: string;
  name: string;
}

const Theme = $x("Theme", undefined, "light");

function Icon({ name }: { name: string }, $ctx: RenderContext) {
  $ctx.used($file);
  const theme = $get($ctx, Theme, $file, 197, 208, "12:17");
  return $h("<i", $a("class", [name, theme]), "></i>");
}

const entry = ({ id, href, name }: Item) => (
  $h($y($f, $at, $file), "<li><a", $y($s, "a", { href: href, ...{ id } }, $at, $file, 325, "18:20"), ">", $k(Icon, { name: name }), $t(name), "</a></li>")
);

const slotOf = (items: readonly Item[]) =>
  function Slot({ class: name }: { class?: string }, $ctx: RenderContext) {
    $ctx.used($file);
    return $h("<ul", $a("class", name), ">", $t(items.map(entry)), "</ul>");
  };

const mark = $h($y($f, $at, $file), $k(Icon, { name: "mark" }));

const more = { title: "t" };
const about = $h($y($f, $at, $file), "<a", $y($s, "a", { ...more, href: undefined, class: undefined }, $at, $file, 638, "33:18", { later: [$y($u, "href", "/about/", $at, $file, 648, "a"), " class=\"c\""] }), ">About</a>");
const picture = $h($y($f, $at, $file), "<img", $y($w, "img", { ...more, src: undefined, alt: undefined }, $at, $file, 705, "34:22", { later: [$y($u, "src", "/a.png", $at, $file, 715, "img"), " alt=\"\""] }));
const quote = $h($y($f, $at, $file), "<blockquote", $y($s, "blockquote", { ...more, cite: undefined }, $at, $file, 765, "35:27", { later: [" cite=\"/source/\""] }), ">Quote</blockquote>");
const form = $h($y($f, $at, $file), "<form", $y($s, "form", { ...more, action: undefined, method: undefined }, $at, $file, 830, "36:20", { later: [$y($u, "action", "/send/", $at, $file, 840, "form"), " method=\"post\""] }), "><button", $y($s, "button", { ...more, formaction: undefined }, $at, $file, 878, "36:68", { later: [$y($u, "formaction", "javascript:alert(1)", $at, $file, 888, "button")] }), ">Send</button></form>");
const plain = $h($y($f, $at, $file), "<span", $y($s, "span", { ...more, class: undefined, lang: undefined }, $at, $file, 963, "37:21", { later: [" class=\"c\" lang=\"en\""] }), ">Plain</span>");
const link = $h($y($f, $at, $file), "<link", $y($w, "link", { ...more, href: undefined }, $at, $file, 1026, "38:20", { later: [$y($u, "href", "/feed.xml", $at, $file, 1036, "link")] }));
const go = (props: { title?: string; children?: string }, to: string) => (
  $h($y($f, $at, $file), "<a", $y($s, "a", { ...props, href: undefined }, $at, $file, 1144, "41:8", { later: [$y($u, "href", to, $at, $file, 1155, "a")] }), ">go</a><a", $y($w, "a", { ...props, href: undefined }, $at, $file, 1179, "42:8", { later: [$y($u, "href", to, $at, $file, 1190, "a")] }), "</a><a", $y($s, "a", { href: "/before/", ...props, ...more, href: undefined, hreflang: undefined }, $at, $file, 1226, "43:24", { later: [$y($u, "href", to, $at, $file, 1247, "a"), " hreflang=\"en\""] }), ">", $t(plain), "</a>")
);

const extras = (color: string) => (
  $h($y($f, $at, $file), $y($head, $at, [["title", $h("<title>From a helper</title>")]]), "<style>", $y($r, $at, "style", $file, 1403, 1428, `i { color: ${color} }`), "</style>", $y($p, $at, Theme, "dark", $h($t(mark)), $file, "53:6"))
);

export default function Page($props: unknown, $ctx: RenderContext) {
  $ctx.used($file);
  const Slot = slotOf([
    { id: "one", href: "/one/", name: "One & only" },
    { id: "two", href: "javascript:alert(1)", name: "Two" },
  ]);
  return (
    $h("<main>", $t(extras("red")), $k($held(Slot, $file, 1732, "65:7"), { class: "list" }), $t(mark), $t(about), $t(picture), $t(quote), $t(form), $t(plain), $t(link), $t(go({ title: "i", children: "from the props" }, "/about/")), $t(go({}, "javascript:alert(1)")), "</main>")
  );
}

$holds({ more: () => more }, [[go, ["more"]]]);