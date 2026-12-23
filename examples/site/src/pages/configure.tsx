import { Head } from "statosphere";
import { Badge } from "../components/badge";
import { CartBadge } from "../components/cart-badge";
import { AddToCart, BasePrice, ColourPicker, Configurator, Price, SizePicker } from "../components/configurator";
import { Stepper } from "../components/stepper";
import { ThemeToggle } from "../components/theme-toggle";

export default function Configure() {
  return (
    <main>
      <Head>
        <title>Configure a shirt</title>
      </Head>
      <p>
        <ThemeToggle /> <CartBadge />
      </p>
      <h1>Configure a shirt</h1>
      <p>
        Colours in stock: <Badge count={3} label="Colours" />
      </p>
      <BasePrice.Provider value={2500}>
        <Configurator>
          <SizePicker sizes={["s", "m", "l"]} />
          <ColourPicker />
          <Price />
          <AddToCart name="Shirt" />
        </Configurator>
      </BasePrice.Provider>
      <Stepper max={3} />
    </main>
  );
}
