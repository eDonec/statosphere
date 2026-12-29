import type { Children } from "statosphere";

export const Menu = $context.live<{ open: boolean; size: string; label: string; onOpenChange?: (open: boolean) => void; toggle: () => void }>();

export function Root({ open, size = "m", onOpenChange, children }: { open: boolean; size?: string; onOpenChange?: (open: boolean) => void; children: Children }) {
  const label = $derived(open ? "Close" : "Open");
  const toggle = () => onOpenChange?.(!open);
  return <Menu.Provider value={{ open, size, label, onOpenChange, toggle }}>{children}</Menu.Provider>;
}

export function Trigger() {
  const menu = $use(Menu);
  return (
    <button type="button" aria-expanded={menu.open} data-size={menu.size} onClick={() => menu.onOpenChange?.(!menu.open)}>
      {menu.label}
    </button>
  );
}

export function Counted({ children }: { children: Children }) {
  let open = $state(false);
  let count = $state(1);
  return (
    <div>
      <Menu.Provider value={{ open, size: "s", label: `${count * 2}`, toggle: () => (count += 1) }}>{children}</Menu.Provider>
      <button type="button" onClick={() => (open = !open)}>
        {count}
      </button>
    </div>
  );
}

export function Demo() {
  let open = $state(false);
  return (
    <section>
      <Root open={open} onOpenChange={(next) => (open = next)}>
        <Trigger />
      </Root>
      <output>{String(open)}</output>
    </section>
  );
}

export default function Page() {
  return (
    <main>
      <Demo />
      <Counted>
        <Trigger />
      </Counted>
    </main>
  );
}
