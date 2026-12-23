export interface CartLine {
  id: string;
  name: string;
  price: number;
  quantity: number;
}

export const cart = $store(
  { lines: [] as CartLine[] },
  {
    persist: "local",
    key: "example-cart",
    version: 2,
    // Version 1 kept one entry for each unit and no quantity.
    migrate: (old) => {
      const lines: CartLine[] = [];
      for (const item of (old as { items: Omit<CartLine, "quantity">[] }).items) {
        const line = lines.find(({ id }) => id === item.id);
        if (line === undefined) lines.push({ ...item, quantity: 1 });
        else line.quantity += 1;
      }
      return { lines };
    },
  },
);

export function addLine(item: Omit<CartLine, "quantity">): void {
  const found = cart.lines.some(({ id }) => id === item.id);
  cart.lines = found
    ? cart.lines.map((line) => (line.id === item.id ? { ...line, quantity: line.quantity + 1 } : line))
    : [...cart.lines, { ...item, quantity: 1 }];
}
