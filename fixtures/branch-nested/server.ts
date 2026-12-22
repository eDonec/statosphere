import { $a, $b, $c, $h, $t, $v, type RenderContext } from "statosphere/render";
const $file = "input.tsx";
interface Problem { message: string }

export function Loader($props: unknown, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  let step = 0;
  let error = null;
  let tries = 0;
  const again = undefined;

  return (
    $h("<section class=\"loader\"", $c($ctx, "aawr", $file, [], [], $load), "><button data-r=\"aawr0\">Load</button><button data-r=\"aawr1\">Fail</button><button data-r=\"aawr2\">Clear</button><button data-r=\"aawr3\">Again</button>", $b($ctx, $file, "15:8", 0, [{ marker: "aawr4", last: 5, name: "p", start: 527, end: 565, html: () => $h("<p class=\"idle\" data-r=\"aawr4\">Idle after <span data-r=\"aawr5\">", $t(tries), "</span></p>") }, { marker: "aawr6", last: 8, name: "div", start: 586, end: 795, html: () => $h("<div class=\"failed\" data-r=\"aawr6\"><b data-r=\"aawr7\"></b><input name=\"note\"><button data-r=\"aawr8\">Retry</button></div>") }, { marker: "aawr9", last: 9, name: "p", start: 806, end: 832, html: () => $h("<p class=\"done\" data-r=\"aawr9\">Loaded</p>") }]), "<output data-r=\"aawr10\">", $t(tries), "</output></section>")
  );
}

export function Nested($props: unknown, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  let open = true;
  let more = false;
  let n = 0;

  return (
    $h("<section class=\"nested\"", $c($ctx, "nlzv", $file, [], [], $load), "><button data-r=\"nlzv0\">Open</button><button data-r=\"nlzv1\">More</button><button data-r=\"nlzv2\">Add</button>", $b($ctx, $file, "37:8", 0, [{ marker: "nlzv3", last: 5, name: "div", start: 1227, end: 1389, html: () => $h("<div", $a("class", ["outer", more && "wide"]), $a("style", { color: "red", "--n": n }), " data-r=\"nlzv3\"><i data-r=\"nlzv4\">", $t(n), "</i>", $b($ctx, $file, "40:12", -1, [{ marker: "nlzv5", last: 5, name: "b", start: 1341, end: 1366, html: () => $h("<b data-r=\"nlzv5\"></b>") }]), "</div>") }]), "</section>")
  );
}

function Card({ title, children }: { title: string; children?: unknown }, $ctx: RenderContext) {
  $ctx.used($file);
  return $h("<article class=\"card\"><h2>", $t(title), "</h2>", $t(children), "</article>");
}

export function Saved({ start }: { start: boolean }, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  let saved = start;

  return (
    $h("<section class=\"saved\"", $c($ctx, "fsih", $file, [saved], [1646], $load), "><button data-r=\"fsih0\">Toggle</button>", $b($ctx, $file, "57:8", (saved) ? 0 : 1, [{ marker: "fsih1", last: 1, name: "Card", start: 1772, end: 1794, mark: [" data-r=\"fsih1\""], html: ($on) => $h($t(Card({ title: "Saved" }, $ctx))) }, { marker: "fsih2", last: 2, name: "p", start: 1797, end: 1844, html: ($on) => $h("<p", $a("class", $on ? saved ? "" : "unsaved" : null), " data-r=\"fsih2\">Not saved</p>") }]), $b($ctx, $file, "58:8", (!saved) ? 0 : -1, [{ marker: "fsih3", last: 3, name: "em", start: 1863, end: 1879, html: ($on) => $h("<em data-r=\"fsih3\">Save it</em>") }]), $b($ctx, $file, "59:8", (saved) ? -1 : 0, [{ marker: "fsih4", last: 4, name: "label", start: 1903, end: 1964, html: ($on) => $h("<label data-r=\"fsih4\"><input type=\"radio\" name=\"keep\" checked>Keep</label>") }]), "</section>")
  );
}

export function Rows({ rows }: { rows: { id: string; label: string }[] }, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  let picked = "";

  return (
    $h("<ul class=\"rows\"", $c($ctx, "rkjr", $file, [], [], $load), ">", $t(rows.map((row, i) => (
        $h("<li><button data-r=\"rkjr0\"", $v($ctx, "s", $file, [row?.id ?? null], [2223]), ">", $t(row.label), "</button>", $b($ctx, $file, "72:12", (picked === row.id) ? 0 : 1, [{ marker: "rkjr1", last: 1, name: "strong", start: 2298, end: 2352, html: ($on) => $h("<strong", $a("title", $on ? `${i}: ${picked}` : null), " data-r=\"rkjr1\"", $a("data-i", i), $v($ctx, "s", $file, [row?.id ?? null], [2289]), ">", $t(row.label), "</strong>") }, { marker: "rkjr2", last: 2, name: "small", start: 2355, end: 2373, html: ($on) => $h("<small data-r=\"rkjr2\">", $t(i), "</small>") }]), "</li>")
      ))), "</ul>")
  );
}

export function Cards({ twice }: { twice: boolean }, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  let open = false;
  let n = 0;
  const close = undefined;

  return (
    $h("<section class=\"cards\"", $c($ctx, "poen", $file, [], [], $load), "><button data-r=\"poen0\">Open</button><button data-r=\"poen1\">Close</button>", $t(Card({ title: "Card", children: $h($b($ctx, $file, "89:10", -1, [{ marker: "poen2", last: 4, name: "p", start: 2764, end: 2867, html: () => $h("<p data-r=\"poen2\"><button data-r=\"poen3\">x</button><i data-r=\"poen4\"></i></p>") }])) }, $ctx)), $t(twice && $h("<div>", $b($ctx, $file, "91:23", 1, [{ marker: "poen5", last: 5, name: "b", start: 2912, end: 2922, html: () => $h("<b data-r=\"poen5\"></b>") }, { marker: "poen6", last: 6, name: "u", start: 2925, end: 2936, html: () => $h("<u data-r=\"poen6\">shut</u>") }]), "</div>")), "</section>")
  );
}

export function Rename($props: unknown, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  let editing = true;
  let saves = 0;

  return (
    $h("<section class=\"rename\"", $c($ctx, "mest", $file, [], [], $load), ">", $b($ctx, $file, "102:8", 0, [{ marker: "mest0", last: 0, name: "input", start: 3109, end: 3225, html: () => $h("<input aria-label=\"Title\" data-r=\"mest0\">") }]), "<output data-r=\"mest1\">", $t(saves), "</output></section>")
  );
}

export function Picks({ rows }: { rows: { id: string }[] }, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  let picked = "b";
  let open = false;
  let n = 0;

  return (
    $h("<section class=\"picks\"", $c($ctx, "zoql", $file, [], [], $load), "><button data-r=\"zoql0\">Open</button><button data-r=\"zoql1\">Add</button><ol>", $t(rows.map((row) => $h($b($ctx, $file, "117:30", (picked === row.id) ? 0 : 1, [{ marker: "zoql2", last: 3, name: "li", start: 3620, end: 3651, html: ($on) => $h("<li class=\"on\" data-r=\"zoql2\"", $v($ctx, "s", $file, [row?.id ?? null], [3611]), ">", $t(row.id), "<span data-r=\"zoql3\">", $t($on ? n : null), "</span></li>") }, { marker: "zoql4", last: 5, name: "li", start: 3654, end: 3722, html: ($on) => $h("<li data-r=\"zoql4\"><button data-r=\"zoql5\"", $v($ctx, "s", $file, [row?.id ?? null], [3691]), ">", $t(row.id), "</button></li>") }])))), "</ol><ul>", $t(rows.map((row, i) => {
          return $h($b($ctx, $file, "120:18", -1, [{ marker: "zoql6", last: 6, name: "li", start: 3807, end: 3849, html: () => $h("<li data-r=\"zoql6\"", $a("data-i", i), ">", $t(row.id), "</li>") }, { marker: "zoql7", last: 7, name: "Card", start: 3852, end: 3875, mark: [" data-r=\"zoql7\""], html: () => $h($t(Card({ title: row.id }, $ctx))) }]));
        })), "</ul>", $b($ctx, $file, "123:8", -1, [{ marker: "zoql8", last: 8, name: "b", start: 3917, end: 3928, html: () => $h("<b data-r=\"zoql8\">many</b>") }, { marker: "zoql9", last: 9, name: "i", start: 3939, end: 3949, html: () => $h("<i data-r=\"zoql9\"></i>") }]), "</section>")
  );
}

export function Draft($props: unknown, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  let editing = true;
  let saves = 0;

  return (
    $h("<section class=\"draft\"", $c($ctx, "szqf", $file, [], [], $load), ">", $b($ctx, $file, "134:8", 0, [{ marker: "szqf0", last: 0, name: "input", start: 4112, end: 4267, html: () => $h("<input aria-label=\"Draft\" data-r=\"szqf0\">") }, { marker: "szqf1", last: 1, name: "span", start: 4270, end: 4287, html: () => $h("<span data-r=\"szqf1\">done</span>") }]), "<output data-r=\"szqf2\">", $t(saves), "</output></section>")
  );
}

export function Leave($props: unknown, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  let editing = true;
  let left = 0;
  const leave = undefined;

  return (
    $h("<section class=\"leave\"", $c($ctx, "xyfx", $file, [], [], $load), ">", $b($ctx, $file, "147:8", 0, [{ marker: "xyfx0", last: 0, name: "input", start: 4523, end: 4615, html: () => $h("<input aria-label=\"Note\" data-r=\"xyfx0\">") }, { marker: "xyfx1", last: 1, name: "em", start: 4618, end: 4631, html: () => $h("<em data-r=\"xyfx1\">gone</em>") }]), "<button data-r=\"xyfx2\">Leave</button><output data-r=\"xyfx3\">", $t(left), "</output></section>")
  );
}

export default function Page($props: unknown, $ctx: RenderContext) {
  $ctx.used($file);
  return (
    $h("<main>", $t(Loader({}, $ctx)), $t(Nested({}, $ctx)), $t(Saved({ start: true }, $ctx)), $t(Saved({ start: false }, $ctx)), $t(Rows({ rows: [{ id: "a", label: "A" }, { id: "b", label: "B" }] }, $ctx)), $t(Cards({ twice: true }, $ctx)), $t(Rename({}, $ctx)), $t(Picks({ rows: [{ id: "a" }, { id: "b" }] }, $ctx)), $t(Draft({}, $ctx)), $t(Leave({}, $ctx)), "</main>")
  );
}
