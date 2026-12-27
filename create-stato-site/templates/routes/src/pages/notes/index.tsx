import { Head } from "statosphere";
import { Finder } from "../../components/finder";
import { noteEntries } from "../../notes";

export default function Notes() {
  return (
    <section class="prose">
      <Head>
        <title>Notes | __TITLE__</title>
        <meta name="description" content="Every note, newest first." />
      </Head>
      <h1 class="title">Notes</h1>
      <Finder label="Find a note" entries={noteEntries} />
    </section>
  );
}
