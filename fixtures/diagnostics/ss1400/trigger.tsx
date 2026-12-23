import type { Children } from "statosphere";

export const Config = $context.live<{ size: string; label: string }>();

export function Configurator({ children, label }: { children: Children; label: string }) {
  let size = $state("m");
  return (
    <form onReset={() => (size = "m")}>
      <Config.Provider value={{ size, label }}>{children}</Config.Provider>
    </form>
  );
}
