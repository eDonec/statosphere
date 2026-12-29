import { $a, $c, $h, $k, $t, type RenderContext } from "statosphere/render";
const $file = "input.tsx";
function Pair($props: unknown, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  let a = 1;
  let b = 1;
  const both = () => {
    a = 2;
    b = 2
  };
  return (
    $h("<p class=\"pair\"", $c($ctx, "oogn", $file, [], [], $load), "><button type=\"button\" data-r=\"oogn0\">Go</button><output><span data-r=\"oogn1\">", $t(a), "</span> <span data-r=\"oogn2\">", $t(b), "</span></output></p>")
  )
}

function Steps($props: unknown, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  const seen: string[] = [];
  let count = 0;
  let last = 0;
  let runs = 0;
  const twice = count * 2;
  ["first", "second"].forEach((name) => seen.push(name));
  const go = async () => {
    if (count === 0) count = 1
    else count++;
    last = twice;
    await Promise.resolve()
    ;[count, last] = [last, count];
    count += 10;
    last--
  };
  return (
    $h("<p class=\"steps\"", $a("title", seen.join()), $c($ctx, "whtw", $file, [], [], $load), "><button type=\"button\" data-r=\"whtw0\">Step</button><output data-r=\"whtw1\">", $t(`${count} ${last} ${twice} ${runs}`), "</output></p>")
  )
}

export default function Page($props: unknown, $ctx: RenderContext) {
  $ctx.used($file);
  return (
    $h("<main>", $k(Pair, {}), $k(Steps, {}), "</main>")
  )
}
