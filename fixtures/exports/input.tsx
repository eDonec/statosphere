import { cwd } from "node:process";

const base = 2;

export const STEP = base + 3;

const ROOT = cwd();

function label(n: number): string {
  return `#${n}`;
}

export { label as tag, ROOT };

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
