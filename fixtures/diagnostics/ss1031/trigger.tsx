import { raw } from "statosphere";

export function Note() {
  let shown = $state("");
  return <button onClick={() => (shown = String(raw("<b>hi</b>")))}>{shown}</button>;
}
