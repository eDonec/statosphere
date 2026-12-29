import { $c, $h, $t, type RenderContext } from "statosphere/render";
const $file = "input.tsx";
function shout(text: string): string;
function shout(count: number): string;
function shout(value: string | number): string {
  return `${value}!`;
}

export default function Page($props: unknown, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  let text = "a";
  function change(next: string): void;
  function change(count: number): void;
  function change(value: string | number) {
    text = shout(String(value));
  }
  return (
    $h("<main", $c($ctx, "ynor", $file, [], [], $load), "><button type=\"button\" data-r=\"ynor0\">", $t(shout(text)), "</button></main>")
  );
}
