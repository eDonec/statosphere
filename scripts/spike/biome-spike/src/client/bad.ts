import { helper } from "./good.ts";

let counter = 0;
var legacy = 1;
const cache = new Map<string, number>();
const registry = new WeakMap<object, number>();
const LIMIT = 10;

console.log("loaded");
document.addEventListener("click", () => helper(LIMIT));
if (LIMIT > 5) helper(1);

export function bump(): number {
  counter += 1;
  cache.set("a", counter + legacy);
  console.log("inside a function is fine");
  let local = 0;
  local += registry.has({}) ? 1 : 0;
  return local;
}
