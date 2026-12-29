import { $a, $c, $e, $h, $k, $n, $s, $t, $u, $w, type RenderContext } from "statosphere/render";
import type { Children } from "statosphere";
const $file = "input.tsx";

interface ButtonProps {
  type?: "button" | "submit";
  title?: string;
  "aria-label"?: string;
  children?: Children;
}

function Button(props: ButtonProps, $ctx: RenderContext) {
  $ctx.used($file);
  return $h("<button", $w("button", { ...props }, $ctx, $file, 224, "11:18", undefined), "</button>");
}

function Anchor({ to, ...rest }: { to: string; class?: string; title?: string }, $ctx: RenderContext) {
  $ctx.used($file);
  return (
    $h("<a", $s("a", { class: "link", ...rest, href: undefined, rel: undefined }, $ctx, $file, 356, "16:21", { later: [$u("href", to, $ctx, $file, 366, "a"), " rel=\"next\""].join("") }), ">Next</a>")
  );
}

function Toggle({ label, ...rest }: { label: string; id?: string; class?: string }, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  let on = false;
  return (
    $h("<button", $s("button", { type: "button", ...rest, class: undefined, onClick: undefined }, $ctx, $file, 565, "25:27", { root: true, later: $a("class", on ? "on" : "off") }), $c($ctx, "kfyh", $file, [], [], $load), ">", $t(label), "</button>")
  );
}

function Title({ level: Tag, ...rest }: { level: "h1" | "h2"; id?: string; children?: Children }, $ctx: RenderContext) {
  $ctx.used($file);
  return $h($e($n(Tag, ["h1", "h2"], $file, "32:11"), $w("h1", { ...rest }, $ctx, $file, 779, "32:15", undefined)));
}

export default function Page($props: unknown, $ctx: RenderContext) {
  $ctx.used($file);
  const size = { width: 40, height: 30 };
  const lazy = true;
  return (
    $h("<main>", $k(Title, { level: "h1", id: "top", children: $h("Spread") }), $k(Button, { type: "submit", title: 'Say "hi" & go', "aria-label": "Send", children: $h("<b>Send</b>") }), $k(Anchor, { to: "/next/", class: "strong" }), "<img", $w("img", { ...size, src: "/a.png", alt: "", ...(lazy ? { loading: "lazy" } : {}) }, $ctx, $file, 1140, "47:12", undefined), $k(Toggle, { label: "Sound", id: "sound", class: "given" }), "</main>")
  );
}
