import type { Hostile } from "../../lib/hostile";

export function Echo({ samples, note }: { samples: readonly Hostile[]; note: string }) {
  let last = $state("");
  return (
    <section class="echo">
      {samples.map((sample) => (
        <button type="button" onClick={() => (last = sample.text)}>{sample.name}</button>
      ))}
      <button type="button" onClick={() => (last = note)}>note</button>
      <output>{last}</output>
      <p title={last}></p>
    </section>
  );
}
