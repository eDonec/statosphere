import { Head } from "statosphere";
import { Card } from "../components/card";
import { Converter } from "../components/converter";
import { Counter } from "../components/counter";
import { noteEntries } from "../notes";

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
          Change <code class="code">src/pages/index.tsx</code> and save it. Add a file beside it and you have a new page.
        </p>
        <p class="actions">
          <a class="button-main" href="/notes/">Read the notes</a>
          <a class="button" href="https://www.statosphere.dev/docs">Read the docs</a>
        </p>
      </section>
      <section class="section">
        <h2 class="heading">Latest notes</h2>
        <ul class="grid">
          {noteEntries.slice(0, 2).map((note) => (
            <Card title={note.title} text={note.text} href={note.href} />
          ))}
        </ul>
      </section>
      <section class="section">
        <h2 class="heading">Live components</h2>
        <div class="grid">
          <Counter start={3} />
          <Converter />
        </div>
      </section>
    </>
  );
}
