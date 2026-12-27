import { saved } from "../stores/saved";

export function SavedCount() {
  return (
    <a class="nav-link" href="/saved/">
      Saved <span class="live" hidden={saved.slugs.length === 0}>{saved.slugs.length}</span>
    </a>
  );
}
