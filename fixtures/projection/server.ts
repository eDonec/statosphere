import { $a, $b, $c, $d, $h, $island, $k, $list, $pick, $row, $t, $v, type RenderContext } from "statosphere/render";
const $file = "input.tsx";
interface Person {
  id: number;
  name: string;
  team: string;
  retired: boolean;
}

const COLOURS = ["red", "green", "blue"];

export function People({ people }: { people: Person[] }, $ctx: RenderContext, $load?: string, $own?: string, $got = true, $data = $island("always")) {
  $ctx.used($file);
  let query = "";
  let by = "name";
  let page = 0;
  const current = people.filter((p) => !p.retired);
  const shown = current.filter((p) => p.name.toLowerCase().includes(query)).toSorted((a, b) => a[by].localeCompare(b[by]));
  const rows = shown.slice(page * 2, page * 2 + 2);
  return (
    $h("<section", $c($ctx, "jmko", $file, [$pick(current, {"name":true,"team":true}, true)], [371], $load, $data), ">", $d($data, "<input type=\"search\"", $a("value", query), " data-r=\"jmko0\"><button type=\"button\" data-r=\"jmko1\">By team</button><table><tbody><tr><th>Name</th></tr>", $list($ctx, $file, 822, 1013, $data, 0, current, rows, (p, i) => (
            $row(p.id, $h("<tr", $a("class", { core: by === "team" && p.team === "Core" }), " data-r=\"jmko2\"", $a("data-i", i), $v($ctx, "s", $file, [p?.team ?? null], [902]), "><td>", $t(p.name), "</td></tr>"))
          )), "<tr><td>End</td></tr></tbody></table><p><span data-r=\"jmko3\">", $t(shown.length), "</span> people</p><button type=\"button\"", $a("disabled", (page + 1) * 2 >= shown.length), " data-r=\"jmko4\">Next</button>"), "</section>")
  );
}

export function Rows({ people }: { people: Person[] }, $ctx: RenderContext, $load?: string, $own?: string, $got = true, $data = $island("always")) {
  $ctx.used($file);
  let down = false;
  return (
    $h("<table", $c($ctx, "rkjr", $file, [$pick(people, {"id":true}, true)], [1395], $load, $data), ">", $d($data, $list($ctx, $file, 1395, 1580, $data, 0, people, people.toSorted((a, b) => (down ? b.id - a.id : a.id - b.id)), ({ id, name }) => {
        const label = `${id}. ${name}`;
        return $row(id, $h("<tr data-r=\"rkjr0\"><td>", $t(label), "</td></tr>"));
      })), "</table>")
  );
}

export function Colours($props: unknown, $ctx: RenderContext, $load?: string, $own?: string, $got = true, $data = $island("always")) {
  $ctx.used($file);
  let open = false;
  let last = false;
  return (
    $h("<div", $c($ctx, "ecne", $file, [$pick(COLOURS, {}, true)], [1874], $load, $data), ">", $d($data, "<button type=\"button\" data-r=\"ecne0\">Open</button><button type=\"button\" data-r=\"ecne1\">Last</button>", $b($ctx, $file, "57:8", -1, [{ marker: "ecne2", last: 3, name: "ul", start: 1869, end: 1955, html: () => $h("<ul data-r=\"ecne2\">", $list($ctx, $file, 1874, 1949, $data, 0, COLOURS, null, (colour) => $row(colour, $h("<li data-r=\"ecne3\">", $t(colour), "</li>"))), "</ul>") }])), "</div>")
  );
}

export function Edits({ people }: { people: Person[] }, $ctx: RenderContext, $load?: string, $own?: string, $got = true, $data = $island("always")) {
  $ctx.used($file);
  let down = false;
  let edits = 0;
  return (
    $h("<form", $c($ctx, "yopg", $file, [$pick(people, {"id":true}, true)], [2129], $load, $data), ">", $d($data, "<ul>", $list($ctx, $file, 2129, 2329, $data, 0, people, people.toSorted((a, b) => (down ? b.id - a.id : a.id - b.id)), (p) => (
          $row(p.id, $h("<li data-r=\"yopg0\"><input", $a("name", p.name), " data-r=\"yopg1\"></li>"))
        )), "</ul><output data-r=\"yopg2\">", $t(edits), "</output>"), "</form>")
  );
}

const LEVELS = [{ name: "low" }, { name: "mid" }, { name: "high" }];

export function Levels({ data }: { data: { tags: string[] } | null }, $ctx: RenderContext, $load?: string, $own?: string, $got = true, $data = $island("always")) {
  $ctx.used($file);
  let from = 1;
  return (
    $h("<aside", $c($ctx, "icqj", $file, [LEVELS, $pick(data?.tags ?? null, {}, true)], [2622, 2750], $load, $data), ">", $d($data, "<ol data-r=\"icqj0\">", $list($ctx, $file, 2622, 2732, $data, 0, LEVELS, LEVELS.filter((level) => LEVELS.indexOf(level) >= from), (level) => $row(level.name, $h("<li data-r=\"icqj1\">", $t(level.name), "</li>"))), "</ol><ul>", $list($ctx, $file, 2750, 2811, $data, 1, data?.tags, data?.tags.slice(from), (tag) => $row(tag, $h("<li data-r=\"icqj2\">", $t(tag), "</li>"))), "</ul><output data-r=\"icqj3\">", $t(from), "</output>"), "</aside>")
  );
}

const people: Person[] = [
  { id: 1, name: "Zoe", team: "Core", retired: false },
  { id: 2, name: "Adam </script>", team: "Web", retired: false },
  { id: 3, name: "Mia", team: "Core", retired: true },
  { id: 4, name: "Ben", team: "Core", retired: false },
];

export default function Page($props: unknown, $ctx: RenderContext) {
  $ctx.used($file);
  return (
    $h("<main>", $k(People, { people: people }), $k(Rows, { people: people }), $k(Colours, {}), $k(Edits, { people: people }), $k(Levels, { data: null }), "</main>")
  );
}
