import type { Children } from "statosphere";

export function Heading({ level, children }: { level: 1 | 2; children: Children }) {
  const Level = level === 1 ? "h1" : "h2";
  return <Level>{children}</Level>;
}
