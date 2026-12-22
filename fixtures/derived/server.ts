import { $a, $c, $h, $t, type RenderContext } from "statosphere/render";
const $file = "input.tsx";
export function Derived({ max }: { max: number }, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  let a = 1;
  let b = 2;
  let c = "x";
  const sum = a + b;
  const left = max - a;
  const unused = b * 100;
  const { first, size } = { first: c.slice(0, 1), size: c.length };
  const suffix = "!", shout = () => c.toUpperCase() + suffix;

  return (
    $h("<div class=\"derived\"", $c($ctx, "jzou", $file, [max, suffix], [172, 350], $load), "><output data-r=\"jzou0\">", $t(sum), "</output><span data-r=\"jzou1\">", $t(`${sum} ${c}`), "</span><p data-r=\"jzou2\">", $t(left), "</p><i", $a("title", first), " data-r=\"jzou3\">", $t(size), "</i><em data-r=\"jzou4\">", $t(shout()), "</em><button data-r=\"jzou5\">a</button><button data-r=\"jzou6\">b</button></div>")
  );
}

export default function Page($props: unknown, $ctx: RenderContext) {
  $ctx.used($file);
  return $h($t(Derived({ max: 10 }, $ctx)));
}
