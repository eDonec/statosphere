import { $c, $h, $t, type RenderContext } from "statosphere/render";
const $file = "input.tsx";
export function Switch($props: unknown, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  let flips = 0;
  return (
    $h("<div class=\"switch\"", $c($ctx, "yapu", $file, [], [], $load), "><button data-r=\"yapu0\">Flip</button><output data-r=\"yapu1\">", $t(flips), "</output></div>")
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

export function Pair($props: unknown, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  let n = 0;
  return (
    $h("<div class=\"pair\"", $c($ctx, "oogn", $file, [], [], $load), "><button data-r=\"oogn0\"><b>Plus</b></button><button data-r=\"oogn1\">Minus</button><output data-r=\"oogn2\">", $t(n), "</output></div>")
  );
}

export function Mark($props: unknown, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  let marks = 0;

  function mark(this: HTMLElement) {
    const toggle = () => this.classList.toggle("on");
    toggle();
    marks += 1;
  }

  return (
    $h("<div class=\"mark\"", $c($ctx, "hgng", $file, [], [], $load), "><button data-r=\"hgng0\">Mark</button><output data-r=\"hgng1\">", $t(marks), "</output></div>")
  );
}

export default function Page($props: unknown, $ctx: RenderContext) {
  $ctx.used($file);
  return (
    $h("<main>", $t(Switch({}, $ctx)), $t(Rows({ items: ["a", "b"] }, $ctx)), $t(Pair({}, $ctx)), $t(Mark({}, $ctx)), "</main>")
  );
}
