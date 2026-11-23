import { cwd } from "node:process";
import { loadPosts } from "./posts.ts";

const base = 2;

export const STEP = base + 3;

export const LIMITS = { low: 1, high: [10, 20] };

export const posts = loadPosts();

export const stamp = Date.now();

const ROOT = cwd();

function label(n: number): string {
  return `#${n}`;
}

export function padded(n: number): string {
  return label(n).padStart(4);
}

export { label as tag, ROOT };

export { loadPosts as load } from "./posts.ts";

export function Step() {
  let n = $state(0);

  return <button onClick={() => (n += STEP)}>{n}</button>;
}

export default function Page() {
  return (
    <main>
      <Step />
    </main>
  );
}
