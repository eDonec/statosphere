import { $c, $h, $k, $t, type RenderContext } from "statosphere/render";
const $file = "input.tsx";
export function Switch($props: unknown, $ctx: RenderContext, $load?: string, $own?: string) {
  $ctx.used($file);
  let flips = 0;
  return (
    $h("<div class=\"switch\"", $own === "" ? "" : $c($ctx, "yapu", $file, [], [], $load), "><button", $own === "" ? "" : " data-r=\"yapu0\"", ">Flip</button><output", $own === "" ? "" : " data-r=\"yapu1\"", ">", $t(flips), "</output></div>")
  );
}

export function Rows({ items }: { items: string[] }, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  let picks = 0;
  return (
    $h("<div class=\"rows\"", $c($ctx, "rkjr", $file, [], [], $load), "><ul>", $t(items.map((item) => (
          $h("<li data-r=\"rkjr0\">", $t(item), "</li>")
        ))), "</ul><output data-r=\"rkjr1\">", $t(picks), "</output></div>")
  );
}

export function Pair($props: unknown, $ctx: RenderContext, $load?: string, $own?: string) {
  $ctx.used($file);
  let n = 0;
  return (
    $h("<div class=\"pair\"", $own === "" ? "" : $c($ctx, "oogn", $file, [], [], $load), "><button", $own === "" ? "" : " data-r=\"oogn0\"", "><b>Plus</b></button><button", $own === "" ? "" : " data-r=\"oogn1\"", ">Minus</button><output", $own === "" ? "" : " data-r=\"oogn2\"", ">", $t(n), "</output></div>")
  );
}

export function Mark($props: unknown, $ctx: RenderContext, $load?: string, $own?: string) {
  $ctx.used($file);
  let marks = 0;

  function mark(this: HTMLElement) {
    const toggle = () => this.classList.toggle("on");
    toggle();
    marks += 1;
  }

  return (
    $h("<div class=\"mark\"", $own === "" ? "" : $c($ctx, "hgng", $file, [], [], $load), "><button", $own === "" ? "" : " data-r=\"hgng0\"", ">Mark</button><output", $own === "" ? "" : " data-r=\"hgng1\"", ">", $t(marks), "</output></div>")
  );
}

export default function Page($props: unknown, $ctx: RenderContext) {
  $ctx.used($file);
  return (
    $h("<main>", $k(Switch, {}), $k(Rows, { items: ["a", "b"] }), $k(Pair, {}), $k(Mark, {}), "</main>")
  );
}
