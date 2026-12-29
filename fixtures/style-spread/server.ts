import { $a, $c, $h, $k, $row, $rows, $t, type RenderContext } from "statosphere/render";
const $file = "input.tsx";
function Bar({ value, style }: { value: number; style?: { [name: string]: string | number } }, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  let width = value;
  return (
    $h("<div", $a("style", { width: `${width}%`, "--least": 0, ...style, "--value": width }), $c($ctx, "qfqa", $file, [width, "width" in { ...style }], [118, 162], $load), "><button type=\"button\" data-r=\"qfqa0\">", $t(width), "</button></div>")
  );
}

export default function Page($props: unknown, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  const look = { color: "red" };
  let rows = [{ id: 1, wide: true }];
  return (
    $h("<section", $c($ctx, "ynor", $file, ["width" in { ...look }], [742], $load), ">", $k(Bar, { value: 2, style: { width: "50%", color: "red" } }), "<button type=\"button\" data-r=\"ynor0\">Add</button><ul>", $rows($ctx, $file, 679, 849, "ynor1", rows, (row) => (
          $row(row.id, $h("<li", $a("style", { width: row.wide ? "100%" : undefined, ...look, "--row": row.id }), ">", $t(row.id), "</li>"))
        ), $h("<li", $a("style", { width: null, ...look, "--row": null }), "> </li>")), "</ul></section>")
  );
}
