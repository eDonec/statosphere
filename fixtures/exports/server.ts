import { $after, $before, $c, $h, $k, $t, type RenderContext } from "statosphere/render";
import { cwd } from "node:process";
import { loadPosts } from "./posts.ts";
const $file = "input.tsx";

const base = 2;

export const STEP = base + 3;

export const LIMITS = { low: 1, high: [10, 20] };

$before($file, () => ({ loadPosts, label, padded, base, STEP, LIMITS }), true);
export const posts = loadPosts();;$after($file, 176, 208, 10, "export const posts = loadPosts();", true, false, ["STEP","base"], []);

export const stamp = Date.now();

const ROOT = cwd();

function label(n: number): string {
  return `#${n}`;
}

export function padded(n: number): string {
  return label(n).padStart(4);
}

export { label as tag, ROOT };

export { loadPosts as load } from "./posts.ts";

export function Step($props: unknown, $ctx: RenderContext, $load?: string, $own?: string) {
  $ctx.used($file);
  let n = 0;

  return $h("<button", $own === "" ? "" : $c($ctx, "uizt", $file, [], [], $load), ">", $t(n), "</button>");
}

export default function Page($props: unknown, $ctx: RenderContext) {
  $ctx.used($file);
  return (
    $h("<main>", $k(Step, {}), "</main>")
  );
}
