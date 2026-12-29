import { $a, $c, $h, $k, $t, $v, type RenderContext } from "statosphere/render";
const $file = "input.tsx";
interface Day {
  text: string;
  on: boolean;
}

const month = (first: number, chosen: number): Day[] => Array.from({ length: 4 }, (_, i) => ({ text: `${first + i}`, on: chosen === i }));

export function Calendar($props: unknown, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  let first = 1;
  let chosen = 3;
  let open = false;
  const days = month(first, chosen);
  const next = first + 1;

  return (
    $h("<div", $c($ctx, "kzdx", $file, [], [], $load), "><button type=\"button\" data-r=\"kzdx0\">", $t(next), "</button><button type=\"button\" data-r=\"kzdx1\">", $t(open ? "Hide" : "Show"), "</button>", $t([0, 1, 2, 3].map((i) => (
        $h("<i", $a("aria-label", days[i]!.text), $a("data-on", days[i]!.on || undefined), " data-r=\"kzdx2\"", $v($ctx, "n", $file, [i], [632]), ">", $t(days[i]!.text), "</i>")
      ))), "</div>")
  );
}

export function Count({ limit }: { limit: number }, $ctx: RenderContext, $load?: string, $own?: string) {
  $ctx.used($file);
  let n = 0;
  const words = `${n} of ${limit}`.split(" ");
  const word = (at: number) => words[at] ?? "";

  return (
    $h("<p", $own === "" ? "" : $c($ctx, "qttd", $file, [limit], [901], $load), "><b", $own === "" ? "" : " data-r=\"qttd0\"", ">", $t(word(0)), "</b><i", $own === "" ? "" : " data-r=\"qttd1\"", ">", $t(word(1)), "</i><u", $own === "" ? "" : " data-r=\"qttd2\"", ">", $t(word(2)), "</u></p>")
  );
}

export function Chosen($props: unknown, $ctx: RenderContext, $load?: string, $own?: string) {
  $ctx.used($file);
  let ids = [1];
  let text = "";
  const known = new Set(ids);

  return (
    $h("<p", $own === "" ? "" : $c($ctx, "focd", $file, [], [], $load), ">", $t([1, 2, 3].filter((id) => known.has(id)).join(text)), "</p>")
  );
}

export function Twice($props: unknown, $ctx: RenderContext, $load?: string, $own?: string) {
  $ctx.used($file);
  let n = 0;
  const text = String(n);

  return $h("<p", $a("title", text), $own === "" ? "" : $c($ctx, "uvll", $file, [], [], $load), ">", $t(text), "</p>");
}

export default function Page($props: unknown, $ctx: RenderContext) {
  $ctx.used($file);
  return (
    $h("<main>", $k(Calendar, {}), $k(Count, { limit: 3 }), $k(Chosen, {}), $k(Twice, {}), "</main>")
  );
}
