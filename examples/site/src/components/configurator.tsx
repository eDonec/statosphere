import type { Children } from "statosphere";
import { formatMoney } from "../money";
import { addLine } from "../stores/cart";

export const Config = $context.live<{ size: string; colour: string }>();
export const BasePrice = $context<number>();

const extra: Record<string, number> = { s: 0, m: 0, l: 300 };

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

export function SizePicker({ sizes }: { sizes: string[] }) {
  const config = $use(Config);
  return (
    <fieldset class="sizes">
      <legend>Size</legend>
      {sizes.map((size) => (
        <button type="button" aria-pressed={config.size === size} onClick={() => (config.size = size)}>
          {size}
        </button>
      ))}
    </fieldset>
  );
}

export function ColourPicker() {
  const config = $use(Config);
  return (
    <label>
      Colour
      <select value={config.colour} onChange={(event) => (config.colour = event.currentTarget.value)}>
        <option>black</option>
        <option>white</option>
        <option>red</option>
      </select>
    </label>
  );
}

export function Price() {
  const config = $use(Config);
  const base = $use(BasePrice);
  return <strong class="price">{formatMoney(base + (extra[config.size] ?? 0))}</strong>;
}

export function AddToCart({ name }: { name: string }) {
  const config = $use(Config);
  const base = $use(BasePrice);
  function add() {
    const chosen = `${name}, ${config.size}, ${config.colour}`;
    addLine({ id: chosen, name: chosen, price: base + (extra[config.size] ?? 0) });
  }
  return (
    <button type="button" class="add" onClick={add}>
      Add to cart
    </button>
  );
}
