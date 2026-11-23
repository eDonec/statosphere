import { raw } from "statosphere";

export function Note() {
  let shown = $state("");
  const bold = raw("<b>hi</b>");
  return (
    <div>
      {bold}
      <button onClick={() => (shown = "hi")}>{shown}</button>
    </div>
  );
}
