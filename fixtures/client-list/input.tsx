interface Product {
  id: string;
  name: string;
  image: string;
  price: number;
  sold: boolean;
}

const formatPrice = (price: number): string => `${price.toFixed(2)} EUR`;

const PRODUCTS: Product[] = [
  { id: "lamp", name: "Lamp", image: "/img/lamp.jpg", price: 20, sold: false },
  { id: "chair", name: "Chair & \"stool\"", image: "javascript:alert(1)", price: 45.5, sold: true },
];

export function ProductList({ products, currency }: { products: Product[]; currency: string }) {
  let shown = $state(products);
  let picked = $state("");
  let place = $state(0);
  return (
    <ul>
      <li>Products</li>
      {shown.map((p: Product, i) => (
        <li key={p.id} class={{ on: picked === p.id }} title={currency} onClick={() => (picked = p.id)}>
          <img src={p.image} alt="" />
          <span>{p.name}</span>
          <data value={p.price}>{formatPrice(p.price)}</data>
          <p>In {currency}, place {i + 1}</p>
          <button type="button" onDblClick={() => { place = i; shown = shown.filter((other) => other.id !== p.id); }}>Remove</button>
        </li>
      ))}
      <li>{place}</li>
    </ul>
  );
}

export function InStock({ products }: { products: Product[] }) {
  let all = $state(products);
  let open = $state(true);
  const left = $derived(all.filter((p) => !p.sold));
  return (
    <section>
      <button type="button" onClick={() => (all = all.toReversed())}>Turn</button>
      <button type="button" onClick={() => (open = !open)}>Open</button>
      {open && <ol>{left.map(({ id, name }) => <li key={id}>{name}</li>)}</ol>}
    </section>
  );
}

export function Later() {
  let found = $state<Product[] | null>(null);
  return (
    <div>
      <button type="button" onClick={() => (found = [{ id: "a", name: "A", image: "/a.jpg", price: 1, sold: false }])}>Find</button>
      {found?.map((p) => <a key={p.id} href={p.image}><img src={p.image} alt="" />{p.name}</a>)}
    </div>
  );
}

export default function Page() {
  return (
    <main>
      <ProductList products={PRODUCTS} currency="euro" />
      <InStock products={PRODUCTS} />
      <Later />
    </main>
  );
}
