import { $a, $c, $h, $k, $t, $url, type RenderContext } from "statosphere/render";
const $file = "input.tsx";
export function Bindings($props: unknown, $ctx: RenderContext, $load?: string, $own?: string) {
  $ctx.used($file);
  let n = 0;

  return (
    $h("<div", $a("data-n", n), $own === "" ? "" : $c($ctx, "faht", $file, [], [], $load), "><p", $a("hidden", n > 0), $own === "" ? "" : " data-r=\"faht0\"", ">hidden</p><button", $a("disabled", n > 1), $own === "" ? "" : " data-r=\"faht1\"", ">disabled</button><div", $a("tabindex", n > 0 ? 0 : -1), $own === "" ? "" : " data-r=\"faht2\"", ">tabindex</div><div", $a("aria-pressed", n > 0), $own === "" ? "" : " data-r=\"faht3\"", ">aria</div><div", $a("aria-label", n > 0 ? "on" : undefined), $own === "" ? "" : " data-r=\"faht4\"", ">aria, general</div><details", $a("open", n > 0), $own === "" ? "" : " data-r=\"faht5\"", "><summary>boolean attribute</summary></details><p", $a("hidden", n > 0 || null), $own === "" ? "" : " data-r=\"faht6\"", ">boolean attribute, other</p><p", $a("class", n > 0 ? "on" : "off"), $own === "" ? "" : " data-r=\"faht7\"", ">class</p><svg><circle", $a("class", n > 0 ? "on" : "off"), " r=\"1\"", $own === "" ? "" : " data-r=\"faht8\"", "></circle></svg><p", $a("class", ["tab", n > 0 && "on", n > 1 ? "two" : "one"]), $own === "" ? "" : " data-r=\"faht9\"", ">class array</p><p", $a("class", { on: n > 0 }), $own === "" ? "" : " data-r=\"faht10\"", ">class object</p><p", $a("style", n > 0 ? "color: red" : ""), $own === "" ? "" : " data-r=\"faht11\"", ">style</p><p", $a("style", { "--n": n, color: n > 0 ? "red" : undefined, margin: 0 }), $own === "" ? "" : " data-r=\"faht12\"", ">style object</p><p", $a("data-on", n > 0), $own === "" ? "" : " data-r=\"faht13\"", ">data, boolean</p><p", $a("data-count", n), $own === "" ? "" : " data-r=\"faht14\"", ">data, number</p><p", $a("data-maybe", n > 0 ? "y" : null), $own === "" ? "" : " data-r=\"faht15\"", ">data, general</p><p", $a("title", n > 0 ? "a" : "b"), $own === "" ? "" : " data-r=\"faht16\"", ">other name, string</p><output", $own === "" ? "" : " data-r=\"faht17\"", ">", $t(n), "</output><a", $url("href", n > 0 ? "/on/" : "/off/", "a"), $own === "" ? "" : " data-r=\"faht18\"", ">URL, string</a><img", $url("src", n > 0 ? "/on.png" : "/off.png", "img"), " alt=\"URL, media\"", $own === "" ? "" : " data-r=\"faht19\"", "><a", $url("href", n > 0 ? "/on/" : null, "a"), $own === "" ? "" : " data-r=\"faht20\"", ">URL, general</a></div>")
  );
}

export default function Page($props: unknown, $ctx: RenderContext) {
  $ctx.used($file);
  return $h($k(Bindings, {}));
}
