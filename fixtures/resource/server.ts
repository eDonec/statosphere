import { $a, $b, $c, $d, $h, $island, $k, $row, $rows, $t, type RenderContext } from "statosphere/render";
const $file = "input.tsx";
interface Product {
  id: string;
  name: string;
}

const read = (response: Response): Promise<Product[]> => response.json() as Promise<Product[]>;

const FIRST: Product[] = [{ id: "a", name: "Lamp & shade" }];

export function Products({ initial, category }: { initial: Product[]; category: string }, $ctx: RenderContext, $load?: string, $own?: string, $got = true, $data = $island("auto")) {
  $ctx.used($file);
  let asked = 0;
  const products = { value: initial, loading: false, error: undefined, refresh() {} };
  
  return (
    $h("<section", $a("aria-busy", products.loading), $c($ctx, "cpbc", $file, [category, products.value], [400, 438], $load, $data), ">", $d($data, "<button type=\"button\" data-r=\"cpbc0\">Refresh</button><button type=\"button\" data-r=\"cpbc1\">Asked <span data-r=\"cpbc2\">", $t(asked), "</span></button>", $b($ctx, $file, "28:8", -1, [{ marker: "cpbc3", last: 3, name: "p", start: 883, end: 917, html: () => $h("<p role=\"alert\" data-r=\"cpbc3\">Could not load</p>") }]), "<ul>", $rows($ctx, $file, 937, 992, "cpbc4", products.value, (p) => $row(p.id, $h("<li>", $t(p.name), "</li>")), $h("<li> </li>")), "</ul>"), "</section>")
  );
}

export function Search($props: unknown, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  let query = "";
  let open = false;
  const found = { value: undefined, loading: false, error: undefined, refresh() {} };
  return (
    $h("<div", $c($ctx, "sxxz", $file, [], [], $load), "><input", $a("value", query), " data-r=\"sxxz0\"><button type=\"button\" data-r=\"sxxz1\">", $t(open ? "Hide" : "Show"), "</button>", $b($ctx, $file, "42:8", -1, [{ marker: "sxxz2", last: 4, name: "ul", start: 1437, end: 1515, html: () => $h("<ul data-r=\"sxxz2\">", $rows($ctx, $file, 1457, 1509, "sxxz3", null, (p) => $row(p.id, $h("<li>", $t(p.name), "</li>")), $h("<li> </li>")), "</ul>") }]), "</div>")
  );
}

export function Report($props: unknown, $ctx: RenderContext, $load?: string, $own?: string) {
  $ctx.used($file);
  const report = { value: "", loading: false, error: undefined, refresh() {} };
  return (
    $h("<p", $own === "" ? "" : $c($ctx, "oehh", $file, [], [], $load), "><button type=\"button\"", $own === "" ? "" : " data-r=\"oehh0\"", ">Read</button><output", $own === "" ? "" : " data-r=\"oehh1\"", ">", $t(report.value), "</output></p>")
  );
}

export default function Page($props: unknown, $ctx: RenderContext) {
  $ctx.used($file);
  return (
    $h("<main>", $k(Products, { initial: FIRST, category: "light" }), $k(Search, {}), $k(Report, {}), "</main>")
  );
}
