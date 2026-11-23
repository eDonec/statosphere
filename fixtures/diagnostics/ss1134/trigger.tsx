import { readFileSync } from "node:fs";

const data = await Promise.resolve("loaded");

export function Reader() {
  let text = $state("");
  return (
    <div>
      <button onClick={() => (text = readFileSync("a.txt", "utf8"))}>read</button>
      <button onClick={() => (text = data)}>data</button>
      <output>{text}</output>
    </div>
  );
}
