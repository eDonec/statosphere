import { $a, $b, $c, $d, $h, $island, $row, $rows, $t, type RenderContext } from "statosphere/render";
const $file = "input.tsx";
interface Task {
  id: string;
  name: string;
  note: string | null;
  done: boolean;
}

const TASKS: Task[] = [
  { id: "a", name: "Wash & dry", note: "Use <cold> water", done: false },
  { id: "b", name: "Fold", note: null, done: true },
];

export function Tasks({ tasks, label }: { tasks: Task[]; label: string }, $ctx: RenderContext, $load?: string, $data = $island("auto")) {
  $ctx.used($file);
  let all = tasks;
  let picked = "a";
  return (
    $h("<ul", $c($ctx, "lpjy", $file, [all, label], [340, 613], $load, $data), ">", $d($data, $rows($ctx, $file, 403, 979, "lpjy0", all, (t, i) => (
        $row(t.id, $h("<li><span data-r=\"lpjy1\">", $t(t.name), "</span>", $b($ctx, $file, "21:12", (t.note) ? 0 : -1, [{ marker: "lpjy2", last: 4, name: "p", start: 514, end: 636, html: ($on) => $h("<p", $a("title", $on ? t.note : null), " data-r=\"lpjy2\">", $b($ctx, $file, "23:16", $on ? (picked === t.id) ? 0 : -1 : -1, [{ marker: "lpjy3", last: 3, name: "b", start: 567, end: 596, html: ($on) => $h("<b class=\"picked\" data-r=\"lpjy3\">", $t($on ? i + 1 : null), "</b>") }], true), "<span data-r=\"lpjy4\">", $t($on ? label : null), "</span></p>") }], true), $b($ctx, $file, "27:12", (t.done) ? 0 : 1, [{ marker: "lpjy5", last: 5, name: "em", start: 670, end: 683, html: ($on) => $h("<em data-r=\"lpjy5\">Done</em>") }, { marker: "lpjy6", last: 7, name: "button", start: 686, end: 762, html: ($on) => $h("<button type=\"button\" data-r=\"lpjy6\">Pick <span data-r=\"lpjy7\">", $t($on ? t.name : null), "</span></button>") }], true), $b($ctx, $file, "28:12", -1, [{ marker: "lpjy8", last: 8, name: "i", start: 792, end: 803, html: () => $h("<i data-r=\"lpjy8\">none</i>") }], true), "<button type=\"button\" data-r=\"lpjy9\">Turn</button></li>"))
      ), $h("<li><span data-r=\"lpjy1\"></span>", $b($ctx, $file, "21:12", -1, [{ marker: "lpjy2", last: 4, name: "p", start: 514, end: 636, html: () => $h("<p data-r=\"lpjy2\">", $b($ctx, $file, "23:16", -1, [{ marker: "lpjy3", last: 3, name: "b", start: 567, end: 596, html: () => $h("<b class=\"picked\" data-r=\"lpjy3\"></b>") }], true), "<span data-r=\"lpjy4\"></span></p>") }], true), $b($ctx, $file, "27:12", -1, [{ marker: "lpjy5", last: 5, name: "em", start: 670, end: 683, html: () => $h("<em data-r=\"lpjy5\">Done</em>") }, { marker: "lpjy6", last: 7, name: "button", start: 686, end: 762, html: () => $h("<button type=\"button\" data-r=\"lpjy6\">Pick <span data-r=\"lpjy7\"></span></button>") }], true), $b($ctx, $file, "28:12", -1, [{ marker: "lpjy8", last: 8, name: "i", start: 792, end: 803, html: () => $h("<i data-r=\"lpjy8\">none</i>") }], true), "<button type=\"button\" data-r=\"lpjy9\">Turn</button></li>"))), "</ul>")
  );
}

export function Views({ tasks }: { tasks: Task[] }, $ctx: RenderContext, $load?: string, $data = $island("auto")) {
  $ctx.used($file);
  let all = tasks;
  let open = false;
  let wide = true;
  return (
    $h("<section", $c($ctx, "amau", $file, [all], [1072], $load, $data), ">", $d($data, "<button type=\"button\" data-r=\"amau0\">Open</button><button type=\"button\" data-r=\"amau1\">Wide</button><button type=\"button\" data-r=\"amau2\">Drop</button>", $b($ctx, $file, "45:8", -1, [{ marker: "amau3", last: 5, name: "ol", start: 1400, end: 1455, html: () => $h("<ol data-r=\"amau3\">", $rows($ctx, $file, 1405, 1449, "amau4", null, (t) => $row(t.id, $h("<li data-r=\"amau5\">", $t(t.name), "</li>")), $h("<li data-r=\"amau5\"></li>")), "</ol>") }]), $b($ctx, $file, "46:8", 0, [{ marker: "amau6", last: 8, name: "div", start: 1471, end: 1526, html: () => $h("<div data-r=\"amau6\">", $rows($ctx, $file, 1477, 1519, "amau7", all, (t) => $row(t.id, $h("<p data-r=\"amau8\">", $t(t.name), "</p>")), $h("<p data-r=\"amau8\"></p>")), "</div>") }, { marker: "amau9", last: 11, name: "ul", start: 1529, end: 1603, html: () => $h("<ul data-r=\"amau9\">", $rows($ctx, $file, 1534, 1597, "amau10", null, (t) => $row(t.id, $h("<li>", $b($ctx, $file, "46:109", (t.done) ? 0 : -1, [{ marker: "amau11", last: 11, name: "s", start: 1575, end: 1590, html: ($on) => $h("<s data-r=\"amau11\">", $t($on ? t.name : null), "</s>") }], true), "</li>")), $h("<li>", $b($ctx, $file, "46:109", -1, [{ marker: "amau11", last: 11, name: "s", start: 1575, end: 1590, html: () => $h("<s data-r=\"amau11\"></s>") }], true), "</li>")), "</ul>") }])), "</section>")
  );
}

export default function Page($props: unknown, $ctx: RenderContext) {
  $ctx.used($file);
  return (
    $h("<main>", $t(Tasks({ tasks: TASKS, label: "note" }, $ctx)), $t(Views({ tasks: TASKS }, $ctx)), "</main>")
  );
}
