import type { Children } from "statosphere";

export const Menu = $context.live<{ open: boolean; onOpenChange?: (open: boolean) => void; size: string }>();

export function Root({ open, onOpenChange, children }: { open: boolean; onOpenChange?: (open: boolean) => void; children: Children }) {
  let size = $state("m");
  return (
    <div>
      <Menu.Provider value={{ open, onOpenChange, size }}>{children}</Menu.Provider>
    </div>
  );
}

export function Trigger() {
  const menu = $use(Menu);
  return (
    <button type="button" onDblClick={() => (menu.size = "l")} onClick={() => menu.onOpenChange?.(!menu.open)}>
      {menu.size}
    </button>
  );
}
