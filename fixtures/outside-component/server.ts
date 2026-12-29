import { $a, $at, $f, $get, $h, $head, $held, $k, $p, $r, $s, $t, $x, $y, type RenderContext } from "statosphere/render";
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

const extras = (color: string) => (
  $h($y($f, $at, $file), $y($head, $at, [["title", $h("<title>From a helper</title>")]]), "<style>", $y($r, $at, "style", $file, 702, 727, `i { color: ${color} }`), "</style>", $y($p, $at, Theme, "dark", $h($t(mark)), $file, "38:6"))
);

export default function Page($props: unknown, $ctx: RenderContext) {
  $ctx.used($file);
  const Slot = slotOf([
    { id: "one", href: "/one/", name: "One & only" },
    { id: "two", href: "javascript:alert(1)", name: "Two" },
  ]);
  return (
    $h("<main>", $t(extras("red")), $k($held(Slot, $file, 1031, "50:7"), { class: "list" }), $t(mark), "</main>")
  );
}
