import "./converter.css";

export function Converter() {
  let celsius = $state("20");
  const fahrenheit = $derived(Math.round(Number(celsius) * 1.8 + 32));

  return (
    <div class="panel">
      <h3 class="card-title">Converter</h3>
      <p class="card-text">A derived value is worked out again when its state changes.</p>
      <p class="converter">
        <label class="label">
          Celsius
          <input class="input-short" type="number" value={celsius} onInput={(event) => (celsius = event.currentTarget.value)} />
        </label>
        <output class="live">{fahrenheit} °F</output>
      </p>
    </div>
  );
}
