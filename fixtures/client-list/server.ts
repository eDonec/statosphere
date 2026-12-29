import { $a, $b, $c, $d, $h, $island, $k, $row, $rows, $t, $url, type RenderContext } from "statosphere/render";
const $file = "input.tsx";
interface Product {
  id: string;
  name: string;
  image: string;
  price: number;
  sold: boolean;
}

const formatPrice = (price: number): string => `${price.toFixed(2)} EUR`;

const PRODUCTS: Product[] = [
  { id: "lamp", name: "Lamp", image: "/img/lamp.jpg", price: 20, sold: false },
  { id: "chair", name: "Chair & \"stool\"", image: "javascript:alert(1)", price: 45.5, sold: true },
];

export function ProductList({ products, currency }: { products: Product[]; currency: string }, $ctx: RenderContext, $load?: string, $own?: string, $got = true, $data = $island("auto")) {
  $ctx.used($file);
  let shown = products;
  let picked = "";
  let place = 0;
  return (
    $h("<ul", $c($ctx, "lcwx", $file, [shown, currency], [512, 719], $load, $data), ">", $d($data, "<li>Products</li>", $rows($ctx, $file, 626, 1097, "lcwx0", shown, (p: Product, i) => (
        $row(p.id, $h("<li", $a("class", { on: picked === p.id }), $a("title", currency), " data-r=\"lcwx1\"><img", $url("src", p.image, "img"), " alt=\"\" data-r=\"lcwx2\"><span data-r=\"lcwx3\">", $t(p.name), "</span><data", $a("value", p.price), " data-r=\"lcwx4\">", $t(formatPrice(p.price)), "</data><p>In <span data-r=\"lcwx5\">", $t(currency), "</span>, place <span data-r=\"lcwx6\">", $t(i + 1), "</span></p><button type=\"button\" data-r=\"lcwx7\">Remove</button></li>"))
      ), $h("<li data-r=\"lcwx1\"><img alt=\"\" data-r=\"lcwx2\"><span data-r=\"lcwx3\"> </span><data data-r=\"lcwx4\"> </data><p>In <span data-r=\"lcwx5\"> </span>, place <span data-r=\"lcwx6\"> </span></p><button type=\"button\" data-r=\"lcwx7\">Remove</button></li>")), "<li data-r=\"lcwx8\">", $t(place), "</li>"), "</ul>")
  );
}

export function InStock({ products }: { products: Product[] }, $ctx: RenderContext, $load?: string, $own?: string, $got = true, $data = $island("auto")) {
  $ctx.used($file);
  let all = products;
  let open = true;
  const left = all.filter((p) => !p.sold);
  return (
    $h("<section", $c($ctx, "zrou", $file, [all], [1224], $load, $data), ">", $d($data, "<button type=\"button\" data-r=\"zrou0\">Turn</button><button type=\"button\" data-r=\"zrou1\">Open</button>", $b($ctx, $file, "45:8", 0, [{ marker: "zrou2", last: 4, name: "ol", start: 1511, end: 1574, html: () => $h("<ol data-r=\"zrou2\">", $rows($ctx, $file, 1516, 1568, "zrou3", left, ({ id, name }) => $row(id, $h("<li>", $t(name), "</li>")), $h("<li> </li>")), "</ol>") }])), "</section>")
  );
}

export function Later($props: unknown, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  let found = null;
  return (
    $h("<div", $c($ctx, "gjed", $file, [], [], $load), "><button type=\"button\" data-r=\"gjed0\">Find</button>", $rows($ctx, $file, 1832, 1920, "gjed1", found, (p) => $row(p.id, $h("<a", $url("href", p.image, "a"), "><img", $url("src", p.image, "img"), " alt=\"\" data-r=\"gjed3\"><span data-r=\"gjed4\">", $t(p.name), "</span></a>")), $h("<a><img alt=\"\" data-r=\"gjed3\"><span data-r=\"gjed4\"> </span></a>")), "</div>")
  );
}

export default function Page($props: unknown, $ctx: RenderContext) {
  $ctx.used($file);
  return (
    $h("<main>", $k(ProductList, { products: PRODUCTS, currency: "euro" }), $k(InStock, { products: PRODUCTS }), $k(Later, {}), "</main>")
  );
}
