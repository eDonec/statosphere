import type { Children } from "statosphere";

const Menu = $context.live<{ open: boolean }>();

export function Root({ children }: { children: Children }) {
  let open = $state(false);
  $effect(() => {
    if (!open) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") open = false;
    };
    addEventListener("keydown", close);
    return () => removeEventListener("keydown", close);
  });
  return <Menu.Provider value={{ open }}>{children}</Menu.Provider>;
}

export function Trigger({ label }: { label: string }) {
  const menu = $use(Menu);
  return <button type="button" aria-expanded={menu.open} onClick={() => (menu.open = !menu.open)}>{label}</button>;
}

export function Panel({ children }: { children: Children }) {
  const menu = $use(Menu);
  return <div hidden={!menu.open}>{children}</div>;
}

export function Named({ name, children }: { name: string; children: Children }) {
  $client(() => {
    document.title = name;
  });
  return <Root>{children}</Root>;
}

export function Toolbar() {
  let open = $state(false);
  let count = $state(0);
  return (
    <Menu.Provider value={{ open }}>
      <Trigger label="Tools" />
      <button type="button" onClick={() => (count += 1)}>{count}</button>
      <button type="button" onClick={() => (open = false)}>Close</button>
    </Menu.Provider>
  );
}

export default function Page() {
  return (
    <main>
      <Root>
        <Trigger label="Outer" />
        text
        <Panel>
          <Root>
            <Trigger label="Inner" />
            <Panel>Inner panel</Panel>
          </Root>
          <Trigger label="Outer again" />
        </Panel>
      </Root>
      <Named name="Named">
        <Trigger label="Named" />
      </Named>
      <Toolbar />
    </main>
  );
}
