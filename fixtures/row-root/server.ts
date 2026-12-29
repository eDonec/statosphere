import { $a, $c, $d, $h, $island, $k, $list, $m, $pick, $row, $rows, $t, type RenderContext } from "statosphere/render";
const $file = "input.tsx";
interface Todo {
  id: number;
  title: string;
}

function Item({ todo }: { todo: Todo }, $ctx: RenderContext, $load?: string, $own?: string) {
  $ctx.used($file);
  let editing = false;
  return (
    $h("<li", $a("class", { item: true, editing }), $own === "" ? "" : $c($ctx, "nyfm", $file, [], [], $load), "><button type=\"button\"", $own === "" ? "" : " data-r=\"nyfm0\"", ">", $t(todo.title), "</button></li>")
  );
}

function Name({ todo, strong }: { todo: Todo; strong: boolean }, $ctx: RenderContext) {
  $ctx.used($file);
  return $h("<tr", $a("class", { strong }), "><td>", $t(todo.title), "</td></tr>");
}

export function Todos({ start }: { start: Todo[] }, $ctx: RenderContext, $load?: string, $own?: string, $got = true, $data = $island("auto")) {
  $ctx.used($file);
  let todos = start;
  let strong = false;
  return (
    $h("<section", $c($ctx, "hqon", $file, [todos], [486], $load, $data), ">", $d($data, "<button type=\"button\" data-r=\"hqon0\">Turn</button><ul>", $rows($ctx, $file, 665, 720, "hqon1", todos, (todo) => $row(todo.id, $h($k(Item, { todo: todo }, undefined, ""))), $h($m([], (($file: string) => ($ctx.used($file), $h("<li><button type=\"button\"> </button></li>")))("input.tsx"))), [], false, "25:12"), "</ul><table><tbody>", $rows($ctx, $file, 748, 819, "hqon3", todos, (todo) => $row(todo.id, $h($k(Name, { todo: todo, strong: strong }))), $h($m([], (($file: string) => ($ctx.used($file), $h("<tr><td> </td></tr>")))("input.tsx"))), [], false, "26:22"), "</tbody></table>"), "</section>")
  );
}

export function Search({ all }: { all: Todo[] }, $ctx: RenderContext, $load?: string, $own?: string, $got = true, $data = $island("always")) {
  $ctx.used($file);
  let query = "";
  return (
    $h("<div", $c($ctx, "sxxz", $file, [$pick(all, {"title":true}, true)], [1048], $load, $data), ">", $d($data, "<input", $a("value", query), " data-r=\"sxxz0\"><ul>", $list($ctx, $file, 1048, 1146, $data, 0, all, all.filter((todo) => todo.title.includes(query)), (todo) => $row(todo.id, $h($m([" data-r=\"sxxz1\""], $k(Item, { todo: todo }))))), "</ul>"), "</div>")
  );
}

const all = [{ id: 1, title: "Buy" }, { id: 2, title: "Sell" }];

export default function Page($props: unknown, $ctx: RenderContext) {
  $ctx.used($file);
  return (
    $h("<main>", $k(Todos, { start: all }), $k(Search, { all: all }), "</main>")
  );
}
