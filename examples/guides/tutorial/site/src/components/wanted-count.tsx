import { wanted } from "../stores/wanted";

export function WantedCount() {
  return <span class="wanted-count" hidden={wanted.slugs.length === 0}>{`Wanted: ${wanted.slugs.length}`}</span>;
}
