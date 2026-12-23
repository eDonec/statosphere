export function Amount({ label, type }: { label: string; type: "number" | "text" }) {
  let amount = $state(0);
  return (
    <fieldset class="amount">
      <legend>{label}</legend>
      <input type={type} step="any" aria-label={label} value={amount} onInput={(e) => (amount = Number(e.currentTarget.value))} />
      <button type="button" onClick={() => (amount = 0)}>Zero</button>
      <button type="button" onClick={() => (amount = 2)}>Two</button>
      <output>{amount}</output>
    </fieldset>
  );
}
