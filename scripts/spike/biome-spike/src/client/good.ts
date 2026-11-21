const LIMIT = 10;
// biome-ignore lint/plugin: the one allowed registry
const registry = new WeakMap<object, number>();

export function helper(value: number): number {
  let total = 0;
  for (let i = 0; i < value; i++) total += i;
  console.log(total);
  return Math.min(total, LIMIT) + (registry.has({}) ? 1 : 0);
}

export const double = (n: number): number => {
  let x = n;
  x *= 2;
  return x;
};
