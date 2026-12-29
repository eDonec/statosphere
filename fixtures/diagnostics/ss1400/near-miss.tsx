import type { Children } from "statosphere";

export const Config = $context.live<{ size: string; label: string }>();
export const Label = $context("none");

export function Configurator({ children, label }: { children: Children; label: string }) {
  let chosen = $state("m");
  return (
    <form onReset={() => (chosen = "m")}>
      <Config.Provider value={{ size: chosen, label }}>
        <Label.Provider value={label}>{children}</Label.Provider>
      </Config.Provider>
    </form>
  );
}
