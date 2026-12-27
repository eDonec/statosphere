import type { Plant } from "../plants";
import "./plant-finder.css";

export function PlantFinder({ plants }: { plants: Plant[] }) {
  let query = $state("");
  let petSafeOnly = $state(false);
  const shown = $derived(
    plants.filter((plant) => plant.name.toLowerCase().includes(query.toLowerCase()) && (plant.petSafe || !petSafeOnly)),
  );

  return (
    <section class="finder">
      <div class="finder-controls">
        <label>
          Search by name
          <input type="search" value={query} onInput={(event) => (query = event.currentTarget.value)} />
        </label>
        <button type="button" aria-pressed={petSafeOnly} onClick={() => (petSafeOnly = !petSafeOnly)}>
          Safe for pets
        </button>
        <output>{shown.length} of {plants.length} plants</output>
      </div>
      <ul>
        {shown.map((plant) => (
          <li key={plant.slug}>
            <a href={`/plants/${plant.slug}/`}>{plant.name}</a>
            <span>{plant.light}</span>
            <span>€{plant.price}</span>
          </li>
        ))}
      </ul>
      <p hidden={shown.length > 0}>We have no plant like that.</p>
    </section>
  );
}
