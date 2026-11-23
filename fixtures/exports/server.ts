import { $c, $h, $t, type RenderContext } from "statosphere/render";
import { cwd } from "node:process";
const $file = "input.tsx";

const base = 2;

export const STEP = base + 3;

const ROOT = cwd();

function label(n: number): string {
  return `#${n}`;
}

export { label as tag, ROOT };

export function Step($props: unknown, $ctx: RenderContext) {
  $ctx.used($file);
  let n = 0;

  return $h("<button", $c($ctx, "uizt", $file, [], []), ">", $t(n), "</button>");
}

export default function Page($props: unknown, $ctx: RenderContext) {
  $ctx.used($file);
  return (
    $h("<main>", $t(Step({}, $ctx)), "</main>")
  );
}
