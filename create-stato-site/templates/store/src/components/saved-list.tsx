import { saved, toggleSaved } from "../stores/saved";

export interface SavedNote {
  slug: string;
  title: string;
}

export function SavedList({ notes }: { notes: SavedNote[] }) {
  const shown = $derived(notes.filter((note) => saved.slugs.includes(note.slug)));

  return (
    <div>
      <ul class="rows">
        {shown.map((note) => (
          <li class="row" key={note.slug}>
            <a class="row-link" href={`/notes/${note.slug}/`}>{note.title}</a>
            <button class="button" type="button" aria-label={`Remove ${note.title}`} onClick={() => toggleSaved(note.slug)}>Remove</button>
          </li>
        ))}
      </ul>
      <p class="muted" hidden={shown.length > 0}>You have not saved a note yet.</p>
    </div>
  );
}
