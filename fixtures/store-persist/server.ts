import { $a, $c, $h, $k, $reflects, $store, type RenderContext } from "statosphere/render";
const $file = "input.tsx";
interface Line {
  id: string;
  quantity: number;
}

export const cart = $store(
  { lines: [] as Line[] },
  {
    persist: "local",
    key: "cart",
    version: 2,
    migrate: (old, version) => (version === 1 ? { lines: (old as { ids: string[] }).ids.map((id) => ({ id, quantity: 1 })) } : { lines: [] }),
  },
);

export const theme = $store({ mode: "light", dense: false }, { persist: "local", key: "theme", reflect: { mode: "data-theme", dense: "data-dense" } });

export function ThemeToggle($props: unknown, $ctx: RenderContext, $load?: string, $own?: string) {
  $ctx.used($file), $reflects($ctx, theme);
  return (
    $h("<button type=\"button\"", $a("aria-pressed", theme.mode === "dark"), $own === "" ? "" : $c($ctx, "yeli", $file, [], [], $load), ">Dark</button>")
  );
}

export function Clear($props: unknown, $ctx: RenderContext, $load?: string, $own?: string) {
  $ctx.used($file);
  return (
    $h("<button type=\"button\"", $own === "" ? "" : $c($ctx, "ykkx", $file, [], [], $load), ">Clear</button>")
  );
}

export default function Page($props: unknown, $ctx: RenderContext) {
  $ctx.used($file);
  return (
    $h("<main>", $k(ThemeToggle, {}), $k(Clear, {}), "</main>")
  );
}
