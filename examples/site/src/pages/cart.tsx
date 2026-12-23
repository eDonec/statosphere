import { Head } from "statosphere";
import { CartBadge } from "../components/cart-badge";
import { CartLines } from "../components/cart-lines";
import { Money } from "../components/money";
import { ThemeToggle } from "../components/theme-toggle";

export default function Cart() {
  return (
    <main>
      <Head>
        <title>Cart</title>
      </Head>
      <p>
        <ThemeToggle /> <CartBadge />
      </p>
      <h1>Cart</h1>
      <p>
        Delivery is <Money cents={450} note="Flat rate" />.
      </p>
      <CartLines />
    </main>
  );
}
