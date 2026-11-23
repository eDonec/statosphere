import { $a, $h, $u, type RenderContext } from "statosphere/render";
const $file = "input.tsx";
export default function Page($props: unknown, $ctx: RenderContext) {
  $ctx.used($file);
  const on = true;
  const off = false;
  const nothing = null;
  const missing = undefined;
  const text = "yes";
  const zero = 0;
  const unsafe = "javascript:alert(1)";
  const guide = "https://example.org/guide.pdf";
  return (
    $h("<form><input disabled><input", $a("hidden", on), "><input", $a("hidden", off), "><input", $a("hidden", nothing), "><input", $a("hidden", missing), "><input", $a("hidden", text), "><input", $a("hidden", zero), "><div", $a("aria-hidden", on), $a("aria-expanded", off), $a("aria-label", nothing), $a("aria-describedby", missing), $a("aria-roledescription", text), "></div><div", $a("data-on", on), $a("data-off", off), $a("data-none", nothing), $a("data-missing", missing), $a("data-text", text), $a("data-zero", zero), " data-empty=\"\"></div><div", $a("title", on), $a("lang", off), $a("dir", nothing), $a("translate", missing), $a("id", text), $a("tabindex", zero), "></div><p class=\"plain\" style=\"color: red\">Constant</p><p", $a("class", ["a", off && "b", ["c", nothing, ["d"]]]), ">Array</p><p", $a("class", { active: on, hidden: off }), ">Object</p><p", $a("style", { color: "blue", "--progress": 0.5 }), ">Style object</p><a", $u("href", "/about/", $ctx, $file, 1109, "a"), ">Constant link</a><a", $u("href", "https://example.org/?a=1&b=2", $ctx, $file, 1151, "a"), " title=\"Fish &amp; &quot;chips&quot;\">External</a><a", $u("href", unsafe, $ctx, $file, 1240, "a"), ">Unsafe</a><img", $u("src", "data:image/png;base64,AAAA", $ctx, $file, 1276, "img"), " alt=\"Pixel\"><object", $u("data", unsafe, $ctx, $file, 1338, "object"), "></object><object", $u("data", guide, $ctx, $file, 1376, "object"), "></object><div", $a("data", unsafe), "></div></form>")
  );
}
