import { $a, $c, $d, $h, $island, $k, $maybe, $t, $v, type RenderContext } from "statosphere/render";
const $file = "input.tsx";
interface Row {
  id: string;
  note?: string;
}

export function Picker({ start, note, big, rows }: { start?: string; note?: string; big?: boolean | null; rows: Row[] }, $ctx: RenderContext, $load?: string, $own?: string, $got = true, $data = $island("auto")) {
  $ctx.used($file);
  let date = start;
  let other = undefined;
  let last = undefined;
  return (
    $h("<div", $c($ctx, "ktcu", $file, [$maybe(date), $maybe(note), $maybe(big)], [193, 362, 425], $load, $data), ">", $d($data, "<button type=\"button\"", $a("title", date === undefined ? note : date), " data-r=\"ktcu0\">", $t(date ?? "Pick a date"), "</button><p data-r=\"ktcu1\">", $t(other ?? "none"), "</p><ul>", $t(rows.map((row) => $h("<li data-r=\"ktcu2\"", $v($ctx, "j", $file, [$maybe(row?.note)], [583]), ">", $t(row.id), "</li>"))), "</ul><p data-r=\"ktcu3\">", $t(last === undefined ? "no note" : last), "</p>"), "</div>")
  );
}

export default function Page($props: unknown, $ctx: RenderContext) {
  $ctx.used($file);
  return $h($k(Picker, { note: "A note", rows: [{ id: "a" }, { id: "b", note: "B" }] }));
}
