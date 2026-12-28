import type { Children } from "statosphere";

export const Menu = $context.live<{ open: boolean }>();

export function Root({ open, children }: { open: boolean; children: Children }) {
  return (
    <div>
      <Menu.Provider value={{ open }}>{children}</Menu.Provider>
    </div>
  );
}

export function Trigger() {
  const menu = $use(Menu);
  return (
    <button type="button" onClick={() => (menu.open = !menu.open)}>
      Menu
    </button>
  );
}
