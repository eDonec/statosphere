export interface Product {
  id: string;
  name: string;
  price: number;
  image: string;
  url: string;
  stock: number;
}

const euro = new Intl.NumberFormat("en", { style: "currency", currency: "EUR" });

function formatPrice(price: number): string {
  return euro.format(price);
}

async function readProducts(response: Response): Promise<Product[]> {
  if (!response.ok) throw new Error(`The API answered ${response.status}.`);
  return response.json();
}

export function ProductList({ initial }: { initial: Product[] }) {
  const products = $resource(({ signal }) => fetch("/api/products.json", { signal }).then(readProducts), { initial, when: "manual" });
  let down = $state(false);
  let pinned = $state<string[]>([]);
  const shown = $derived(
    products.value.toSorted(
      (a, b) => pinned.indexOf(b.id) - pinned.indexOf(a.id) || (down ? b.price - a.price : a.price - b.price),
    ),
  );

  return (
    <section class="products" aria-busy={products.loading}>
      <p class="products-actions">
        <button type="button" onClick={products.refresh}>Refresh</button>
        <button type="button" onClick={() => (down = !down)}>{down ? "Lowest price first" : "Highest price first"}</button>
      </p>
      {products.error ? <p role="alert">The new list did not arrive, so these are the products from before.</p> : null}
      <ul>
        {shown.map((product) => (
          <li key={product.id} id={product.id}>
            <img src={product.image} alt="" width="64" height="64" />
            <a href={product.url}>{product.name}</a>
            <span>{formatPrice(product.price)}</span>
            {product.stock === 0 && <em>Out of stock</em>}
            <button
              type="button"
              aria-pressed={pinned.includes(product.id)}
              onClick={() => {
                pinned = pinned.includes(product.id) ? pinned.filter((id) => id !== product.id) : [...pinned, product.id];
              }}
            >
              Pin
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
