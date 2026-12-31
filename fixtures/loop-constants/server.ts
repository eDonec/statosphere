import { $a, $b, $c, $d, $given, $h, $island, $k, $late, $list, $pick, $row, $t, $takes, $v, type RenderContext } from "statosphere/render";
const $file = "input.tsx";
interface Day {
  text: string;
  on: boolean;
}

const month = (first: number, chosen: number): Day[] => Array.from({ length: 4 }, (_, i) => ({ text: `${first + i}`, on: chosen === i }));

function Cell({ day, onPick }: { day: Day; onPick: () => void }, $ctx: RenderContext, $load?: string, $own?: string) {
  $ctx.used($file), $takes({ onPick: onPick }, $file, 204, "Cell");
  return $h("<td", $a("class", day.on ? "on" : ""), !$own ? $late($ctx, "zgrj", $load, $own) : $c($ctx, "zgrj", $file, [], [], $load), $own ?? "", ">", $t(day.text), "</td>");
}

export function Calendar($props: unknown, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  let first = 1;
  let chosen = 3;
  const days = month(first, chosen);

  return (
    $h("<table", $c($ctx, "kzdx", $file, [], [], $load), "><tbody><tr>", $t([0].map((at) => $h($k(Cell, { day: days[at]!, onPick: $given }, undefined, " data-o=\"kzdx0\"" + $v($ctx, "n", $file, [at], [586]))))), $t([1].map((at) => {
            const day = days[at]!;
            return $h($k(Cell, { day: day, onPick: $given }, undefined, " data-o=\"kzdx1\"" + $v($ctx, "n", $file, [at], [684])));
          })), "</tr><tr>", $t(["a", "b"].map((name, i) => {
            const label = name.toUpperCase();
            const day = days[i + 2]!;
            const { text, on } = day;
            return (
              $h("<td", $a("data-on", on || undefined), " data-r=\"kzdx2\"", $a("data-i", i), "><button type=\"button\"", $a("title", `${label} ${text}`), " data-r=\"kzdx3\"", $a("data-i", i), $v($ctx, "s", $file, [label], [1106]), ">", $t(text), "</button>", $b($ctx, $file, "35:18", (on) ? 0 : -1, [{ marker: "kzdx4", last: 4, name: "b", start: 1225, end: 1238, html: ($on) => $h("<b data-r=\"kzdx4\"", $a("data-i", i), ">", $t($on ? text : null), "</b>") }]), "</td>")
            );
          })), "</tr></tbody></table>")
  );
}

export function People({ people }: { people: { id: number; name: string; team: { name: string } }[] }, $ctx: RenderContext, $load?: string, $own?: string, $got = true, $data = $island("always")) {
  $ctx.used($file);
  let team = "";
  let chosen = 1;

  return (
    $h("<ul", $c($ctx, "jmko", $file, [$pick(people, {"team":{"name":true}}, true)], [1523], $load, $data), ">", $d($data, $list($ctx, $file, 1523, 1980, $data, 0, people, people.filter((person) => person.team.name.includes(team)), (person) => {
        const same = person.team.name === team;
        const mark = same ? "*" : `${person.id === chosen}`;
        return (
          $row(person.id, $h("<li", $a("class", mark), " data-r=\"jmko0\"", $v($ctx, "j", $file, [person?.team?.name ?? null, person?.id ?? null], [1621, 1685]), "><button type=\"button\" data-r=\"jmko1\"", $v($ctx, "j", $file, [person?.team?.name ?? null, person?.id ?? null], [1621, 1867]), ">", $t(person.name), "</button><i", $a("hidden", !same), " data-r=\"jmko2\"", $v($ctx, "j", $file, [person?.team?.name ?? null, person?.id ?? null], [1621, 1685]), ">", $t(mark), "</i></li>"))
        );
      })), "</ul>")
  );
}

export default function Page($props: unknown, $ctx: RenderContext) {
  $ctx.used($file);
  return (
    $h("<main>", $k(Calendar, {}), $k(People, { people: [{ id: 1, name: "Ada", team: { name: "Core" } }, { id: 2, name: "Bo", team: { name: "Web" } }] }), "</main>")
  );
}
