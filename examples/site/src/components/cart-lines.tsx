import { cart } from "../stores/cart";
import { Money } from "./money";

export function CartLines() {
  const total = $derived(cart.lines.reduce((sum, line) => sum + line.price * line.quantity, 0));
  return (
    <section class="cart">
      <p hidden={cart.lines.length > 0}>The cart is empty.</p>
      <ul>
        {cart.lines.map((line) => (
          <li key={line.id}>
            <b>{line.name}</b>
            <span class="quantity">{line.quantity}</span>
            <Money cents={line.price * line.quantity} note={`${line.quantity} at ${line.price}`} />
            <button type="button" onClick={() => (cart.lines = cart.lines.filter(({ id }) => id !== line.id))}>
              Remove
            </button>
          </li>
        ))}
      </ul>
      <output>{String(total)}</output>
    </section>
  );
}
