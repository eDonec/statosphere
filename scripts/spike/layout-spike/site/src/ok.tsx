import { defineConfig, type Live } from "statosphere";
export const config = defineConfig({ site: "https://example.com" });
export function Counter(props: { start: number; label: Live<string> }) {
  let count = $state(props.start);
  const double = $derived(count * 2);
  return <div class="counter"><button onclick={() => { count += 1; }}>{double}</button></div>;
}
