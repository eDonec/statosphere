import ss2006 from "../compiler/diagnostics/ss2006.ts";
import { type RenderContext, stateOf } from "./context.ts";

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

export function join(parts: readonly Part[]): string | Promise<string> {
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

export function $n(value: unknown, members: readonly string[], _ctx: RenderContext, file: string, position: string): string {
  const found = members.find((member) => member === value);
  if (found !== undefined) return found;
  const given = typeof value === "string" ? JSON.stringify(value) : typeof value;
  const allowed = members.map((member) => JSON.stringify(member)).join(" or ");
  throw new Error(`${file}:${position}: The value of this tag is ${given}, which its type does not allow. It can be ${allowed}.`);
}

export function $e(name: string, ...parts: readonly Part[]): Part {
  return join([`<${name}`, ...parts, `</${name}>`]);
}

function rawPart(child: unknown): Part {
  if (child === true || child === false || child === null || child === undefined) return "";
  if (child instanceof Html) return child.html;
  if (child instanceof Promise) return child.then(rawPart);
  if (Array.isArray(child)) return join(child.map(rawPart));
  return String(child);
}

const closers: Readonly<Record<string, readonly string[]>> = { style: ["</style"], script: ["</script", "<!--"] };

function checkRaw(ctx: RenderContext, tag: string, file: string, start: number, end: number, text: string): string {
  const lower = text.toLowerCase();
  const found = (closers[tag] ?? []).find((closer) => lower.includes(closer));
  if (found !== undefined) {
    stateOf(ctx).diagnostics.push({
      code: ss2006.code,
      severity: ss2006.severity,
      file,
      start,
      end,
      message: ss2006.message(file, tag, found),
      fix: ss2006.fix(file, tag),
    });
  }
  return text;
}

export function $r(ctx: RenderContext, tag: string, file: string, start: number, end: number, ...children: readonly unknown[]): Part {
  const text = join(children.map(rawPart));
  return typeof text === "string"
    ? checkRaw(ctx, tag, file, start, end, text)
    : text.then((done) => checkRaw(ctx, tag, file, start, end, done));
}
