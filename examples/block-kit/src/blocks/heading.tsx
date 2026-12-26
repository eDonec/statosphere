export function Heading({ level = 2, text }: { level?: 1 | 2 | 3; text: JSX.Element | string }) {
  const Tag = level === 1 ? "h1" : level === 2 ? "h2" : "h3";
  return <Tag>{text}</Tag>;
}
