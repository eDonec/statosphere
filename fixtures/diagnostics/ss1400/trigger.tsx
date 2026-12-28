import type { Children } from "statosphere";

export const Config = $context.live<{ size: string; label: string }>();

export function Configurator({ children, given }: { children: Children; given: { label: string } }) {
  let size = $state("m");
  return (
    <form onReset={() => (size = "m")}>
      <Config.Provider value={{ size, ...given }}>{children}</Config.Provider>
    </form>
  );
}
