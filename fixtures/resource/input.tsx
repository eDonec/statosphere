interface Product {
  id: string;
  name: string;
}

const read = (response: Response): Promise<Product[]> => response.json() as Promise<Product[]>;

const FIRST: Product[] = [{ id: "a", name: "Lamp & shade" }];

export function Products({ initial, category }: { initial: Product[]; category: string }) {
  let asked = $state(0);
  const products = $resource(({ signal }) => fetch(`/api/products?c=${category}`, { signal }).then(read), { initial });
  $effect(() => {
    document.title = products.loading ? "Loading" : `${products.value.length} products`;
  });
  return (
    <section aria-busy={products.loading}>
      <button type="button" onClick={products.refresh}>Refresh</button>
      <button
        type="button"
        onClick={() => {
          asked += 1;
          products.refresh();
        }}
      >
        Asked {asked}
      </button>
      {products.error ? <p role="alert">Could not load</p> : null}
      <ul>{products.value.map((p) => <li key={p.id}>{p.name}</li>)}</ul>
    </section>
  );
}

export function Search() {
  let query = $state("");
  let open = $state(false);
  const found = $resource(({ signal }) => fetch(`/api/search?q=${encodeURIComponent(query)}`, { signal }).then(read));
  return (
    <div>
      <input value={query} onInput={(e) => (query = e.currentTarget.value)} />
      <button type="button" onClick={() => (open = !open)}>{open ? "Hide" : "Show"}</button>
      {found.value && <ul hidden={!open}>{found.value.map((p) => <li key={p.id}>{p.name}</li>)}</ul>}
    </div>
  );
}

export function Report() {
  const report = $resource(({ signal }) => fetch("/api/report", { signal }).then((response) => response.text()), { initial: "", when: "manual" });
  return (
    <p>
      <button type="button" onClick={report.refresh}>Read</button>
      <output>{report.value}</output>
    </p>
  );
}

export default function Page() {
  return (
    <main>
      <Products initial={FIRST} category="light" />
      <Search />
      <Report />
    </main>
  );
}
