import { saved, toggleSaved } from "../stores/saved";

export function SaveButton({ slug }: { slug: string }) {
  const isSaved = $derived(saved.slugs.includes(slug));

  return (
    <button class="button" type="button" onClick={() => toggleSaved(slug)}>
      {isSaved ? "Saved" : "Save this note"}
    </button>
  );
}
