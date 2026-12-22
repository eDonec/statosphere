import { $c, $h, $t, type RenderContext } from "statosphere/render";

const $file = "input.tsx";

export function Clock({ limit }: { limit: number }, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  let n = 0;
  let status = "idle";
  let width = 0;
  const double = n * 2;
  const shown = () => `${double} of ${limit}`;
  const measure = (event: Event) => {
    width += Number(event.type.length);
  };
  const target = undefined;

  

  

  

  

  return (
    $h("<div class=\"clock\"", $c($ctx, "snpj", $file, [limit], [242], $load), "><output class=\"n\" data-r=\"snpj0\">", $t(n), "</output><output class=\"status\" data-r=\"snpj1\">", $t(status), "</output><output class=\"width\" data-r=\"snpj2\">", $t(width), "</output><button data-r=\"snpj3\">Add</button><button data-r=\"snpj4\">Nine</button><button data-r=\"snpj5\">Each</button><button data-r=\"snpj6\">Throw</button><button data-r=\"snpj7\">Load</button><button data-r=\"snpj8\">Get</button><button data-r=\"snpj9\">Stop</button></div>")
  );
}

export function Focus($props: unknown, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  let open = false;
  let focused = 0;
  const field = undefined;

  

  return (
    $h("<div class=\"focus\"", $c($ctx, "acva", $file, [], [], $load), "><button data-r=\"acva0\">Open</button><input aria-label=\"Field\" data-r=\"acva1\"><output data-r=\"acva2\">", $t(focused), "</output></div>")
  );
}

export default function Page($props: unknown, $ctx: RenderContext) {
  $ctx.used($file);
  return (
    $h("<main>", $t(Clock({ limit: 5 }, $ctx)), $t(Focus({}, $ctx)), "</main>")
  );
}
