import { Head } from "statosphere";
import { SavedList } from "../components/saved-list";
import { notes } from "../notes";

export default function Saved() {
  return (
    <section class="prose">
      <Head>
        <title>Saved | __TITLE__</title>
        <meta name="description" content="The notes you saved in this browser." />
      </Head>
      <h1 class="title">Saved</h1>
      <p class="lead">The list lives in this browser. Open the site in a second tab and the two stay in step.</p>
      <SavedList notes={notes.map(({ slug, title }) => ({ slug, title }))} />
    </section>
  );
}
