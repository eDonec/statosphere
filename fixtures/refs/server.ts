import { $c, $h, $t, type RenderContext } from "statosphere/render";
const $file = "input.tsx";
export function Fields({ rows, hint }: { rows: string[]; hint: boolean }, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  let seen = 0;
  const root = undefined;
  const field = undefined;
  const note = undefined;
  const unread = undefined;
  const items = undefined;
  const parts = undefined;

  const focusField = () => field.focus();

  return (
    $h("<section class=\"fields\"", $c($ctx, "mrtw", $file, [], [], $load), "><input aria-label=\"Name\" data-r=\"mrtw0\">", $t(hint && $h("<p data-r=\"mrtw1\">Hint</p>")), "<ul>", $t(rows.map((row) => $h("<li data-r=\"mrtw2\">", $t(row), "</li>"))), "</ul><i>unread</i><b data-r=\"mrtw3\">one</b><em data-r=\"mrtw4\">two</em><button data-r=\"mrtw5\">Focus</button><button data-r=\"mrtw6\">Count</button><button data-r=\"mrtw7\">Join</button><output data-r=\"mrtw8\">", $t(seen), "</output></section>")
  );
}

export function Plain($props: unknown, $ctx: RenderContext) {
  $ctx.used($file);
  const box = undefined;
  return $h("<aside>Plain</aside>");
}

export default function Page($props: unknown, $ctx: RenderContext) {
  $ctx.used($file);
  return (
    $h("<main>", $t(Fields({ rows: ["a", "b"], hint: false }, $ctx)), $t(Plain({}, $ctx)), "</main>")
  );
}
