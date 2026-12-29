import { $a, $c, $d, $h, $island, $k, $late, $m, $row, $rows, $t, type RenderContext } from "statosphere/render";
const $file = "input.tsx";
interface Line {
  id: string;
  name: string;
  cents: number;
}

const money = (cents: number): string => (cents / 100).toFixed(2);

function Money({ cents, note = "" }: { cents: number; note?: string }, $ctx: RenderContext, $load?: string, $own?: string) {
  $ctx.used($file);
  return (
    $h("<span class=\"money\"", $a("title", note), $own === undefined ? $late($ctx, "knsq", $load, $own) : $c($ctx, "knsq", $file, [], [], $load), $own ?? "", "><data", $a("value", String(cents)), $own === undefined ? "" : " data-r=\"knsq0\"", ">", $t(money(cents)), "</data></span>")
  );
}

function Note({ name, start = 0 }: { name: string; start?: number }, $ctx: RenderContext, $load?: string, $own?: string, $got = true, $data = $island("auto")) {
  $ctx.used($file);
  let open = false;
  let count = start;
  const label = `${name}: ${count}`;
  const add = () => {
    count += 1;
  };
  return (
    $h("<div class=\"note\"", $own === "" ? "" : $c($ctx, "pxod", $file, [count, name], [453, 489], $load, $data), ">", $d($data, "<button type=\"button\"", $a("aria-expanded", open), $own === "" ? "" : " data-r=\"pxod0\"", ">", $t(label), "</button><button type=\"button\"", $own === "" ? "" : " data-r=\"pxod1\"", ">Add</button><p", $a("hidden", !open), $own === "" ? "" : " data-r=\"pxod2\"", ">", $t(`${label} for ${name}`), "</p>"), "</div>")
  );
}

const Like = ($props: unknown, $ctx: RenderContext, $load?: string, $own?: string) => {
  $ctx.used($file);
  let liked = false;
  return (
    $h("<button type=\"button\"", $own === "" ? "" : $c($ctx, "elan", $file, [], [], $load), ">", $t(liked ? "Liked" : "Like"), "</button>")
  );
};

export function Lines({ first }: { first: Line[] }, $ctx: RenderContext, $load?: string, $own?: string, $got = true, $data = $island("auto")) {
  $ctx.used($file);
  let lines = first;
  const total = lines.reduce((sum, { cents }) => sum + cents, 0);
  return (
    $h("<div", $c($ctx, "trre", $file, [lines], [1093], $load, $data), ">", $d($data, "<button type=\"button\" data-r=\"trre0\">Turn</button><ul>", $rows($ctx, $file, 1321, 1510, "trre1", lines, (line) => (
          $row(line.id, $h("<li>", $m([" data-r=\"trre2\""], $k(Money, { cents: line.cents, note: "each" })), $m([" data-r=\"trre3\""], $k(Note, { name: line.name }, undefined, "")), $m([" data-r=\"trre4\""], $k(Like, {}, undefined, "")), "</li>"))
        ), $h("<li>", $m([" data-r=\"trre2\""], (($file: string) => ($ctx.used($file), $h("<span class=\"money\"><data> </data></span>")))("input.tsx")), $m([" data-r=\"trre3\""], (($file: string) => ($ctx.used($file), $h("<div class=\"note\"><button type=\"button\"> </button><button type=\"button\">Add</button><p> </p></div>")))("input.tsx")), $m([" data-r=\"trre4\""], (($file: string) => ($ctx.used($file), $h("<button type=\"button\"> </button>")))("input.tsx")), "</li>"), [], false, "55:10"), "</ul>", $k(Money, { cents: total }, undefined, " data-o=\"trre5\"")), "</div>")
  );
}

export default function Page($props: unknown, $ctx: RenderContext) {
  $ctx.used($file);
  return (
    $h("<main>", $k(Like, {}), $k(Lines, { first: [{ id: "a", name: "Mug", cents: 1250 }] }), "</main>")
  );
}
