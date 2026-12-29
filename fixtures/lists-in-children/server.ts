import { $b, $h, $island, $k, $list, $pick, $q, $row, $rows, $t, type RenderContext } from "statosphere/render";
import type { Children } from "statosphere";
const $file = "input.tsx";

function Box({ children }: { children?: Children }, $ctx: RenderContext) {
  $ctx.used($file);
  return $h("<fieldset>", $t(children), "</fieldset>");
}

export function Emails($props: unknown, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  let emails = [1];
  let open = true;
  return (
    $h($k(Box, { children: $h("<button type=\"button\" data-r=\"jeif0\">Add</button><div>", $rows($ctx, $file, 359, 443, "jeif1", emails, (email) => $row(email, $h("<p data-r=\"jeif2\">", $t(email), "</p>")), $h("<p data-r=\"jeif2\"> </p>")), "</div>", $b($ctx, $file, "14:8", 0, [{ marker: "jeif3", last: 5, name: "ul", start: 466, end: 576, html: () => $h("<ul data-r=\"jeif3\">", $rows($ctx, $file, 471, 570, "jeif4", emails, (email) => (email > 1 ? $row("0:" + (email), $h("<li>", $t(email), "</li>")) : $row("1:" + (email), $h("<li><b>One</b></li>"))), [$h("<li> </li>"), $h("<li><b>One</b></li>")]), "</ul>") }])) }, $load, $q($ctx, "jeif", $file, [], [], $load)))
  );
}

const people = [{ id: "x", age: 3 }, { id: "y", age: 1 }];

export function People($props: unknown, $ctx: RenderContext, $load?: string, $own?: string, $got = true, $data = $island("always")) {
  $ctx.used($file);
  let min = 0;
  return $h($k(Box, { children: $h("<button type=\"button\" data-r=\"jmko0\">Older</button><ul>", $list($ctx, $file, 789, 886, $data, 0, people, people.filter((person) => person.age > min), (person) => $row(person.id, $h("<li data-r=\"jmko1\">", $t(person.id), "</li>"))), "</ul>") }, $load, $q($ctx, "jmko", $file, [$pick(people, {"age":true}, true)], [789], $load, "", "", $data)));
}

export default function Page($props: unknown, $ctx: RenderContext) {
  $ctx.used($file);
  return $h("<main>", $k(Emails, {}), $k(People, {}), "</main>");
}
