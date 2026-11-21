import { $a, $h, $t, type RenderContext } from "statosphere/render";
const $file = "input.tsx";
function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function Item({ delay, label }: { delay: number; label: string }, $ctx: RenderContext) {
  $ctx.used($file);
  await wait(delay);
  const id = $ctx.id();
  return (
    $h("<li><label", $a("for", id), ">", $t(label), "</label><input", $a("id", id), "></li>")
  );
}

function Late({ text }: { text: string }, $ctx: RenderContext) {
  $ctx.used($file);
  return $h("<p>", $t(wait(5).then(() => text)), "</p>");
}

export default function Page($props: unknown, $ctx: RenderContext) {
  $ctx.used($file);
  const first = $ctx.id();
  return (
    $h("<main", $a("aria-labelledby", first), "><h1", $a("id", first), ">Async children</h1><ul>", $t(Item({ delay: 30, label: "First" }, $ctx)), $t(Item({ delay: 10, label: "Second" }, $ctx)), $t(Item({ delay: 20, label: "Third" }, $ctx)), "</ul>", $t(Late({ text: "Written in place" }, $ctx)), $t(wait(1).then(() => "after the paragraph")), "</main>")
  );
}
