import { Head, type PageProps } from "statosphere";
import { SaveButton } from "../../components/save-button";
import { notes } from "../../notes";

export const paths = () => notes.map((note) => ({ params: { slug: note.slug }, props: { note } }));

export default function NotePage({ props }: PageProps<typeof paths>) {
  const { note } = props;

  return (
    <article class="prose">
      <Head>
        <title>{note.title} | __TITLE__</title>
        <meta name="description" content={note.summary} />
      </Head>
      <p class="muted">
        <time datetime={note.date}>{note.date}</time>
      </p>
      <h1 class="title">{note.title}</h1>
      {note.text.map((paragraph) => (
        <p class="paragraph">{paragraph}</p>
      ))}
      <p class="actions">
        <SaveButton slug={note.slug} />
        <a class="button" href="/notes/">All notes</a>
      </p>
    </article>
  );
}
