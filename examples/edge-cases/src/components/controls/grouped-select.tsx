export function GroupedSelect({ start }: { start: string }) {
  let size = $state(start);
  return (
    <fieldset class="grouped">
      <legend>Size</legend>
      <select aria-label="Size" value={size} onChange={(e) => (size = e.currentTarget.value)}>
        <option value="">Choose</option>
        <optgroup label="Small">
          <option value="0">Zero</option>
          <option>  Extra   small </option>
        </optgroup>
        <optgroup label="Large">
          <option value={'"q" & <x>'}>Odd</option>
        </optgroup>
      </select>
      <button type="button" onClick={() => (size = "")}>Clear</button>
      <button type="button" onClick={() => (size = "0")}>Zero</button>
      <button type="button" onClick={() => (size = "missing")}>Missing</button>
      <output>{size}</output>
    </fieldset>
  );
}
