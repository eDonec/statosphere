import { $a, $c, $d, $h, $island, $k, $row, $rows, $store, $t, type RenderContext } from "statosphere/render";
const $file = "input.tsx";
interface Item {
  id: string;
  name: string;
}

export const cart = $store({ items: [] as Item[], open: false });

function add(item: Item) {
  cart.items = [...cart.items, item];
}

export function AddButton({ item }: { item: Item }, $ctx: RenderContext, $load?: string, $own?: string, $got = true, $data = $island("auto")) {
  $ctx.used($file);
  return (
    $h("<button type=\"button\"", $c($ctx, "umkt", $file, [item], [295], $load, $data), ">", $d($data, "Add ", $t(item.name)), "</button>")
  );
}

export function CartCount($props: unknown, $ctx: RenderContext, $load?: string, $own?: string) {
  $ctx.used($file);
  return (
    $h("<span class=\"count\"", $a("hidden", cart.items.length === 0), $own === "" ? "" : $c($ctx, "wcbd", $file, [], [], $load), ">", $t(cart.items.length), "</span>")
  );
}

export function Drawer($props: unknown, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  let filter = "";
  return (
    $h("<aside", $a("hidden", !cart.open), $c($ctx, "daay", $file, [], [], $load), "><button type=\"button\" data-r=\"daay0\">Close</button><input", $a("value", filter), " data-r=\"daay1\"><ul>", $rows($ctx, $file, 798, 1066, "daay2", cart.items, (item) => (
          $row(item.id, $h("<li><b data-r=\"daay3\">", $t(item.name), "</b><button type=\"button\" data-r=\"daay4\">Remove</button></li>"))
        ), $h("<li><b data-r=\"daay3\"> </b><button type=\"button\" data-r=\"daay4\">Remove</button></li>")), "</ul></aside>")
  );
}

export default function Page($props: unknown, $ctx: RenderContext) {
  $ctx.used($file);
  return (
    $h("<main>", $k(AddButton, { item: { id: "a", name: "Mug" } }), $k(CartCount, {}), $k(Drawer, {}), "</main>")
  );
}
