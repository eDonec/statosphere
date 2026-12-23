import { Head } from "statosphere";
import { Notice } from "statosphere-example-ui-kit/notice.tsx";
import { Heading } from "../components/heading";
import { type Product, ProductList } from "../components/product-list";

const products: Product[] = [
  { id: "lamp", name: "Desk lamp", price: 58, image: "/products/built.png", url: "/shop/#lamp", stock: 7 },
  { id: "stool", name: "Oak stool", price: 89, image: "/products/built.png", url: "/shop/#stool", stock: 3 },
  { id: "mug", name: "Stoneware mug", price: 12.5, image: "/products/built.png", url: "/shop/#mug", stock: 20 },
  { id: "shelf", name: "Wall shelf", price: 45, image: "/products/built.png", url: "/shop/#shelf", stock: 2 },
  { id: "clock", name: "Wall clock", price: 34, image: "/products/built.png", url: "/shop/#clock", stock: 0 },
  { id: "kettle", name: "Steel kettle", price: 42, image: "/products/built.png", url: "/shop/#kettle", stock: 5 },
];

export default function Shop() {
  return (
    <main>
      <Head>
        <title>Shop</title>
      </Head>
      <Heading level={1}>Shop</Heading>
      <p>The build renders this list from the products it knew. Refresh asks the API for the products of today.</p>
      <Notice label="Delivery">Orders placed before noon leave the same day.</Notice>
      <ProductList initial={products} />
    </main>
  );
}
