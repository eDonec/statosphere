import { readFileSync } from "node:fs";

export function Reader() {
  const file = readFileSync("a.txt", "utf8");
  let text = $state("");
  return (
    <div>
      <button onClick={() => (text = file)}>read</button>
      <output>{text}</output>
    </div>
  );
}
