export function Stamp({ when, extra }: { when: Date; extra: any }) {
  let shown = $state("");
  return <button onClick={() => (shown = String(when) + String(extra))}>{shown}</button>;
}
