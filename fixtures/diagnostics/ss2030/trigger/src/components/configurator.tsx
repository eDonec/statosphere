import type { Children } from "statosphere";

export const Config = $context.live<{ size: string }>();

export function Configurator({ children }: { children?: Children }) {
  let open = $state(true);
  let size = $state("m");
  return (
    <form>
      <button type="button" onClick={() => (open = !open)}>
        {open ? "Close" : "Open"}
      </button>
      <Config.Provider value={{ size }}>{children}</Config.Provider>
    </form>
  );
}

export function Size() {
  const config = $use(Config);
  return <p>{config.size}</p>;
}
