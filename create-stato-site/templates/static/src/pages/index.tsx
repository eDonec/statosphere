import { Head } from "statosphere";
import { Card } from "../components/card";
import { guides } from "../guides";

export default function Home() {
  return (
    <>
      <Head>
        <title>__TITLE__</title>
        <meta name="description" content="A site built with StatoSphere." />
      </Head>
      <section class="hero">
        <h1 class="title">Your site is ready</h1>
        <p class="lead">
          Change <code class="code">src/pages/index.tsx</code> and save it. This page is plain HTML and ships no script.
        </p>
        <p class="actions">
          <a class="button-main" href="https://www.statosphere.dev/docs/tutorial">Follow the tutorial</a>
          <a class="button" href="https://www.statosphere.dev/docs">Read the docs</a>
        </p>
      </section>
      <section class="section">
        <h2 class="heading">Where to go next</h2>
        <ul class="grid">
          {guides.map((guide) => (
            <Card title={guide.title} text={guide.text} href={guide.href} />
          ))}
        </ul>
      </section>
    </>
  );
}
