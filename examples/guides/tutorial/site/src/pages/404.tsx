import { Head } from "statosphere";

export default function NotFound() {
  return (
    <>
      <Head>
        <title>Page not found | Fern Lane</title>
      </Head>
      <h1>Page not found</h1>
      <p>
        There is nothing at this address. <a href="/">See all plants</a>.
      </p>
    </>
  );
}
