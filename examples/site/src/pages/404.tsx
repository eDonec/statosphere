import { Head } from "statosphere";

export default function NotFound() {
  return (
    <main>
      <Head>
        <title>Page not found</title>
      </Head>
      <h1>Page not found</h1>
      <p>There is no page at this address.</p>
      <p>
        <a href="/">Go to the home page</a>
      </p>
    </main>
  );
}
