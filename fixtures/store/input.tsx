interface Item {
  id: string;
  name: string;
}

export const cart = $store({ items: [] as Item[], open: false });

function add(item: Item) {
  cart.items = [...cart.items, item];
}

export function AddButton({ item }: { item: Item }) {
  return (
    <button type="button" onClick={() => add(item)}>
      Add {item.name}
    </button>
  );
}

export function CartCount() {
  return (
    <span class="count" hidden={cart.items.length === 0}>
      {cart.items.length}
    </span>
  );
}

export function Drawer() {
  let filter = $state("");
  return (
    <aside hidden={!cart.open}>
      <button type="button" onClick={() => (cart.open = !cart.open)}>
        Close
      </button>
      <input value={filter} onInput={(event) => (filter = event.currentTarget.value)} />
      <ul>
        {cart.items.map((item) => (
          <li key={item.id}>
            <b>{item.name}</b>
            <button type="button" onClick={() => (cart.items = cart.items.filter(({ id }) => id !== item.id))}>
              Remove
            </button>
          </li>
        ))}
      </ul>
    </aside>
  );
}

export default function Page() {
  return (
    <main>
      <AddButton item={{ id: "a", name: "Mug" }} />
      <CartCount />
      <Drawer />
    </main>
  );
}
