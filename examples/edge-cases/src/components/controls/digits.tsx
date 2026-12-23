export function Digits() {
  let digits = $state("12");
  return (
    <label class="digits">
      Digits
      <input value={digits} onInput={(e) => (digits = e.currentTarget.value.replace(/\D/g, ""))} />
      <output>{digits}</output>
    </label>
  );
}
