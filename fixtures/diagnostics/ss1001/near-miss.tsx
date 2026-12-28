import type { Children } from "statosphere";

const Menu = $context.live<{ open: boolean }>();

export function Root({ children }: { children: Children }) {
  let open = $state(false);
  return <Menu.Provider value={{ open }}>{children}</Menu.Provider>;
}

export function Pair() {
  return (
    <>
      <output>0</output>
      <button>+</button>
    </>
  );
}
