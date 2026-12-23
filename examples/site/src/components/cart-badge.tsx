import { cart } from "../stores/cart";

export function CartBadge() {
  const units = $derived(cart.lines.reduce((sum, line) => sum + line.quantity, 0));
  return (
    <a class="cart-badge" href="/cart/">
      Cart <span hidden={units === 0}>{units}</span>
    </a>
  );
}
