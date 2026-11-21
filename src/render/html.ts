export class Html {
  readonly html: string;
  constructor(html: string) {
    this.html = html;
  }
}

export type Part = string | Promise<string>;

export function escapeText(text: string): string {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

export function escapeAttribute(text: string): string {
  return escapeText(text).replaceAll('"', "&quot;");
}

function join(parts: readonly Part[]): string | Promise<string> {
  if (!parts.some((part) => typeof part !== "string")) return parts.join("");
  return Promise.all(parts).then((done) => done.join(""));
}

export function $h(...parts: readonly Part[]): Html | Promise<Html> {
  const joined = join(parts);
  return typeof joined === "string" ? new Html(joined) : joined.then((done) => new Html(done));
}

export function $t(child: unknown): Part {
  if (child === true || child === false || child === null || child === undefined) return "";
  if (child instanceof Html) return child.html;
  if (child instanceof Promise) return child.then($t);
  if (Array.isArray(child)) return join(child.map($t));
  return escapeText(String(child));
}
