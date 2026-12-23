export function LateOptions() {
  let cities = $state<string[]>(["Paris"]);
  let city = $state("Paris");
  return (
    <fieldset class="late-options">
      <legend>City</legend>
      <select aria-label="City" value={city} onChange={(e) => (city = e.currentTarget.value)}>
        {cities.map((name) => (
          <option key={name} value={name}>{name}</option>
        ))}
      </select>
      <button type="button" onClick={() => { cities = ["Lyon", "Nice", "Paris"]; city = "Nice"; }}>Load</button>
      <button type="button" onClick={() => (cities = ["Lyon", "Paris", "Nice"])}>Reorder</button>
      <button type="button" onClick={() => (cities = ["Lyon"])}>Drop</button>
      <button type="button" onClick={() => (cities = ["Lyon", "Nice"])}>Restore</button>
      <output>{city}</output>
    </fieldset>
  );
}
