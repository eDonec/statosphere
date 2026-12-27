import { Head } from "statosphere";

export default function NotFound() {
  return (
    <section class="hero">
      <Head>
        <title>Page not found | __TITLE__</title>
      </Head>
      <h1 class="title">Page not found</h1>
      <p class="lead">There is nothing at this address.</p>
      <p class="actions">
        <a class="button" href="/">Go to the home page</a>
      </p>
    </section>
  );
}
