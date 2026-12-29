import { $a, $c, $d, $h, $island, $k, $list, $pick, $row, $t, type RenderContext } from "statosphere/render";
const $file = "input.tsx";
interface City {
  name: string;
  founded: Date;
  mayor: { name: string; age: number };
  tags: string[];
}

const isOld = (city: City): boolean => city.name.length > 3;

export function Greeting({ labels }: { labels: Record<string, string> }, $ctx: RenderContext, $load?: string, $own?: string) {
  $ctx.used($file);
  let lang = "en";
  return $h("<button type=\"button\"", $own === "" ? "" : $c($ctx, "ccxg", $file, [$pick(labels, {"en":true,"fr":true})], [373], $load), ">", $t(labels[lang]), "</button>");
}

export function Cities({ cities }: { cities: City[] }, $ctx: RenderContext, $load?: string, $own?: string, $got = true, $data = $island("always")) {
  $ctx.used($file);
  let age = 0;
  return (
    $h("<ul", $c($ctx, "ktfs", $file, [$pick(cities, {"mayor":{"age":true},"tags":{"length":true}}, true)], [535], $load, $data), ">", $d($data, $list($ctx, $file, 535, 656, $data, 0, cities, cities.filter((city) => city.mayor.age > age && city.tags.length > 0), (city) => $row(city.name, $h("<li data-r=\"ktfs0\">", $t(city.name), "</li>")))), "</ul>")
  );
}

export function Names({ names }: { names: { first: string; last: string }[] }, $ctx: RenderContext, $load?: string, $own?: string, $got = true, $data = $island("always")) {
  $ctx.used($file);
  let query = "";
  return (
    $h("<div", $c($ctx, "fduu", $file, [$pick(names, {"last":true}, true)], [894], $load, $data), ">", $d($data, "<input", $a("value", query), " data-r=\"fduu0\"><ul>", $list($ctx, $file, 894, 995, $data, 0, names, names.filter(({ last }) => last.includes(query)), (n) => $row(n.last, $h("<li data-r=\"fduu1\">", $t(n.first), " ", $t(n.last), "</li>"))), "</ul>"), "</div>")
  );
}

export default function Page($props: unknown, $ctx: RenderContext) {
  $ctx.used($file);
  const cities: City[] = [{ name: "Fez", founded: new Date(0), mayor: { name: "A", age: 40 }, tags: ["old"] }];
  return (
    $h("<main>", $k(Greeting, { labels: { en: "Hello", fr: "Bonjour", de: "Hallo" } }), $k(Cities, { cities: cities.filter((city) => !isOld(city)) }), $k(Names, { names: [{ first: "Ada", last: "Byron" }] }), "</main>")
  );
}
