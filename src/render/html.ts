import ss2006 from "../compiler/diagnostics/ss2006.ts";
import { enter, type RenderContext, stateOf } from "./context.ts";

export class Html {
  readonly html: Part;
  constructor(html: Part) {
    this.html = html;
  }
}

export type Text = string | Promise<string>;
export type Part = Text | ((ctx: RenderContext) => Text);

export function escapeText(text: string): string {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

export function escapeAttribute(text: string): string {
  return escapeText(text).replaceAll('"', "&quot;");
}

const isString = (part: Part): part is string => typeof part === "string";

export function write(part: Part, ctx: RenderContext): Text {
  return typeof part === "function" ? part(ctx) : part;
}

// A promise that nothing awaits, because its place is never written or another part failed first, must not stop the worker.
function handled<T>(value: T): T {
  if (value instanceof Promise) value.catch(() => undefined);
  return value;
}

export function collect(parts: readonly Part[], finish: (texts: readonly string[]) => string): Part {
  if (parts.every(isString)) return finish(parts);
  return (ctx) => {
    const texts = parts.map((part) => handled(write(part, ctx)));
    return texts.every(isString) ? finish(texts) : Promise.all(texts).then(finish);
  };
}

// The parser drops one newline after the opening tag of these elements.
export function keepNewline(text: string): string {
  return /^[\r\n]/.test(text) ? `\n${text}` : text;
}

export function $nl(...parts: readonly Part[]): Part {
  return map(join(parts), keepNewline);
}

export function join(parts: readonly Part[]): Part {
  return collect(parts, (texts) => texts.join(""));
}

export function map(part: Part, finish: (text: string) => string): Part {
  return collect([part], ([text]) => finish(text as string));
}

export function later<T>(promise: Promise<T>, then: (value: T) => Part): Part {
  handled(promise);
  return (ctx) => promise.then((value) => write(then(value), ctx));
}

export function $h(...parts: readonly Part[]): Html {
  return new Html(join(parts));
}

export function $j(make: (ctx: RenderContext) => Html | Promise<Html>): Html {
  return new Html((ctx) => {
    const made = make(ctx);
    return made instanceof Promise ? made.then(({ html }) => write(html, ctx)) : write(made.html, ctx);
  });
}

type Component = (props: object, ctx: RenderContext, load?: string, own?: string) => unknown;

export function $k(tag: unknown, props: object, load?: string, own?: string): Part {
  if (typeof tag !== "function") throw new Error(`A component in this markup is ${tag === null ? "null" : typeof tag}, not a function.`);
  return (at) => {
    const ctx = enter(at, tag.name, load);
    return write($t((tag as Component)(props, ctx, load, own)), ctx);
  };
}

export function $t(child: unknown): Part {
  if (child === true || child === false || child === null || child === undefined) return "";
  if (child instanceof Html) return child.html;
  if (child instanceof Promise) return later(child, $t);
  if (Array.isArray(child)) return join(child.map($t));
  return escapeText(String(child));
}

export function $m(mark: readonly string[], part: Part | Html): Part {
  return map(part instanceof Html ? part.html : part, (html) => {
    const end = /^<[^\s/>]+/.exec(html)?.[0].length;
    if (end === undefined) throw new Error("A component in the row of a list returned something other than one host element.");
    return html.slice(0, end) + mark.join("") + html.slice(end);
  });
}

export function $n(value: unknown, members: readonly string[], file: string, position: string): string {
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
  if (child instanceof Promise) return later(child, rawPart);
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
  stateOf(ctx).inline[tag === "script" ? "scripts" : "styles"].push(text);
  return text;
}

export function $r(ctx: RenderContext, tag: string, file: string, start: number, end: number, ...children: readonly unknown[]): Part {
  return map(join(children.map(rawPart)), (text) => checkRaw(ctx, tag, file, start, end, text));
}
