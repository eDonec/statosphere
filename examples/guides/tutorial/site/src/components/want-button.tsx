import { wanted } from "../stores/wanted";
import "./want-button.css";

export function WantButton({ slug }: { slug: string }) {
  const isWanted = $derived(wanted.slugs.includes(slug));

  function toggle() {
    wanted.slugs = isWanted ? wanted.slugs.filter((other) => other !== slug) : [...wanted.slugs, slug];
  }

  return (
    <button type="button" class="want-button" aria-pressed={isWanted} onClick={toggle}>
      {isWanted ? "On your wanted list" : "Add to wanted list"}
    </button>
  );
}
