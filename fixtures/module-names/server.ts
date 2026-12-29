import { $c, $d, $h, $island, $k, $t, $v, type RenderContext } from "statosphere/render";

const $file = "input.tsx";

function show(this: unknown, event: Event) {
  document.title = event.type;
}

interface Album {
  name: string;
  pictures: { file: string; text: string }[];
}

export function Bar($props: unknown, $ctx: RenderContext, $load?: string, $own?: string) {
  $ctx.used($file);
  return (
    $h("<div", $own === "" ? "" : $c($ctx, "qfqa", $file, [], [], $load), "><button type=\"button\"", $own === "" ? "" : " data-r=\"qfqa0\"", ">Undo</button><button type=\"button\"", $own === "" ? "" : " data-r=\"qfqa1\"", ">Show</button></div>")
  );
}

export function Slides({ titles, album }: { titles: string[]; album: Album }, $ctx: RenderContext, $load?: string, $own?: string, $got = true, $data = $island("auto")) {
  $ctx.used($file);
  let at = 0;
  return (
    $h("<p", $own === "" ? "" : $c($ctx, "vads", $file, [titles, album?.pictures ?? null], [554, 585], $load, $data), ">", $d($data, "<button type=\"button\"", $own === "" ? "" : " data-r=\"vads0\"", ">", $t(titles[at]), "</button><i", $own === "" ? "" : " data-r=\"vads1\"", ">", $t(album.pictures[at]?.text), "</i><b>", $t(titles[0]), "</b>"), "</p>")
  );
}

export function Rows({ albums }: { albums: Album[] }, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  let at = 0;
  return $h("<ul", $c($ctx, "rkjr", $file, [], [], $load), ">", $t(albums.map((album) => $h("<li><button type=\"button\" data-r=\"rkjr0\"", $v($ctx, "j", $file, [album?.pictures ?? null], [841]), ">", $t(album.pictures[at]?.file), "</button></li>"))), "</ul>");
}

export default function Page($props: unknown, $ctx: RenderContext) {
  $ctx.used($file);
  const album = { name: "Kiln", pictures: [{ file: "a.jpg", text: "One" }, { file: "b.jpg", text: "Two" }] };
  return (
    $h("<main>", $k(Bar, {}), $k(Slides, { titles: ["First", "Second"], album: album }), $k(Rows, { albums: [album] }), "</main>")
  );
}
