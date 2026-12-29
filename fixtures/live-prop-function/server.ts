import { $a, $c, $h, $k, $late, $t, type RenderContext } from "statosphere/render";
const $file = "input.tsx";
function Called({ value, mark = "" }: { value: string; mark?: string }, $ctx: RenderContext, $load?: string, $own?: string) {
  $ctx.used($file);
  function label() {
    return `${value.toUpperCase()}${mark}`;
  }
  const title = () => label().trim();
  return $h("<p", $a("title", title()), $own === undefined ? $late($ctx, "moxl", $load, $own) : $c($ctx, "moxl", $file, [mark], [131], $load), $own ?? "", ">", $t(label()), "</p>");
}

function Rest({ mark, ...rest }: { value: string; mark: string }, $ctx: RenderContext, $load?: string, $own?: string) {
  $ctx.used($file);
  const label = () => rest.value.toUpperCase();
  return $h("<p", $a("class", mark), $own === undefined ? $late($ctx, "pqre", $load, $own) : $c($ctx, "pqre", $file, [], [], $load), $own ?? "", ">", $t(label()), "</p>");
}

export default function Page($props: unknown, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  let value = "a";
  return (
    $h("<main", $c($ctx, "ynor", $file, [], [], $load), "><button type=\"button\" data-r=\"ynor0\">More</button>", $k(Called, { value: value, mark: "!" }, undefined, " data-o=\"ynor1\""), $k(Rest, { value: value, mark: "m" }, undefined, " data-o=\"ynor2\""), "</main>")
  );
}
