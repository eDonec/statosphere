import type { Children } from "statosphere";

export const Config = $context.live<{ size: string; colour: string }>();

export function Configurator({ children }: { children: Children }) {
  let size = $state("m");
  let colour = $state("black");
  return (
    <form class="configurator">
      <Config.Provider value={{ size, colour }}>{children}</Config.Provider>
      <output>{`${size}, ${colour}`}</output>
      <button type="button" onClick={() => ((size = "m"), (colour = "black"))}>
        Reset
      </button>
    </form>
  );
}

export function SizePicker() {
  const config = $use(Config);
  return (
    <fieldset>
      {["s", "m", "l"].map((size) => (
        <button type="button" aria-pressed={config.size === size} onClick={() => (config.size = size)}>
          {size}
        </button>
      ))}
    </fieldset>
  );
}

export function Preview({ alt }: { alt: string }) {
  const config = $use(Config);
  return <img src={`/shirt-${config.colour}.png`} alt={alt} />;
}

export default function Page() {
  return (
    <main>
      <Configurator>
        <SizePicker />
        <Preview alt="Shirt" />
      </Configurator>
    </main>
  );
}
