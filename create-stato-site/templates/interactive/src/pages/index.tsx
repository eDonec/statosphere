import { Head } from "statosphere";
import { Converter } from "../components/converter";
import { Counter } from "../components/counter";
import { Finder } from "../components/finder";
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
          Change <code class="code">src/pages/index.tsx</code> and save it. The yellow values follow what you do. The rest of this page is plain HTML.
        </p>
        <p class="actions">
          <a class="button-main" href="https://www.statosphere.dev/docs/tutorial">Follow the tutorial</a>
          <a class="button" href="https://www.statosphere.dev/docs">Read the docs</a>
        </p>
      </section>
      <section class="section">
        <h2 class="heading">Live components</h2>
        <div class="grid">
          <Counter start={3} />
          <Converter />
        </div>
      </section>
      <section class="section">
        <h2 class="heading">Where to go next</h2>
        <Finder label="Find a guide" entries={guides} />
      </section>
    </>
  );
}
