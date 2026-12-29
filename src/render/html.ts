import ss2006 from "../compiler/diagnostics/ss2006.ts";
import { asWritten, enter, mayStartAlone, type Outer, type RenderContext, stateOf } from "./context.ts";
import { settled } from "./serialize.ts";
import { inert, withoutHeads } from "./tokens.ts";

export class Html {
  readonly html: Part;
  constructor(html: Part) {
    this.html = html;
  }
}

export type Text = string | Promise<string>;
export type Writer = (ctx: RenderContext, out: Output) => void;
export type Part = Text | Writer | readonly Part[];

const special = /[&<>]/;

export function escapeText(text: string): string {
  const escaped = special.test(text) ? text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;") : text;
  return inert(escaped, "&#xE000;");
}

const specialInAttribute = /[&<>"]/;

export function escapeAttribute(text: string): string {
  return specialInAttribute.test(text) ? escapeText(text).replaceAll('"', "&quot;") : inert(text, "&#xE000;");
}

// A promise that nothing awaits, because its place is never written or another part failed first, must not stop the worker.
function handled<T>(value: T): T {
  if (value instanceof Promise) value.catch(() => undefined);
  return value;
}

export class Output {
  private readonly texts: Text[] = [];
  private waits = false;

  add(text: string): void {
    this.texts.push(text);
  }

  wait(text: Promise<string>): void {
    this.texts.push(handled(text));
    this.waits = true;
  }

  done(): Text {
    return this.waits ? Promise.all(this.texts).then((texts) => texts.join("")) : this.texts.join("");
  }
}

export function add(part: Part, ctx: RenderContext, out: Output): void {
  if (typeof part === "string") out.add(part);
  else if (typeof part === "function") part(ctx, out);
  else if (part instanceof Promise) out.wait(part);
  else for (const inner of part as readonly Part[]) add(inner, ctx, out);
}

export function write(part: Part, ctx: RenderContext): Text {
  if (typeof part === "string") return part;
  const out = new Output();
  add(part, ctx, out);
  return out.done();
}

const isString = (part: Part): part is string => typeof part === "string";

export function collect(parts: readonly Part[], finish: (texts: readonly string[]) => string): Part {
  if (parts.every(isString)) return finish(parts);
  return (ctx, out) => {
    const texts = parts.map((part) => handled(write(part, ctx)));
    add(texts.every(isString) ? finish(texts) : Promise.all(texts).then(finish), ctx, out);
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
  let text = "";
  for (const part of parts) {
    if (typeof part !== "string") return parts;
    text += part;
  }
  return text;
}

export function map(part: Part, finish: (text: string) => string): Part {
  return collect([part], ([text]) => finish(text as string));
}

export function later<T>(promise: Promise<T>, then: (value: T) => Part): Part {
  handled(promise);
  return (ctx, out) => out.wait(promise.then((value) => write(then(value), ctx)));
}

export function $h(...parts: readonly Part[]): Html {
  return new Html(join(parts));
}

export function $j(make: (ctx: RenderContext) => Html | Promise<Html>): Html {
  return new Html((ctx, out) => {
    const made = make(ctx);
    add(made instanceof Promise ? made.then(({ html }) => write(html, ctx)) : made.html, ctx, out);
  });
}

export const $at = Symbol("the render context");

type Helper = (...args: never[]) => Part;

export function $y(helper: Helper, ...args: readonly unknown[]): Part {
  return (ctx, out) => add(helper(...(args.map((arg) => (arg === $at ? ctx : arg)) as never[])), ctx, out);
}

type Component = (props: object, ctx: RenderContext, load?: string, own?: string, fed?: boolean | number) => unknown;

// The markup that one component gives to another.
function given(props: object, author: RenderContext): object {
  const written = (value: unknown): unknown => {
    if (value instanceof Html) return typeof value.html === "string" ? value : new Html((ctx, out) => add(value.html, asWritten(ctx, author), out));
    return Array.isArray(value) && value.some((item) => item instanceof Html) ? value.map(written) : value;
  };
  return Object.fromEntries(Object.entries(props).map(([name, value]) => [name, written(value)]));
}

// `fed` says whether the live props have a value. `sent` has a bit for each of them that the list sends to a built row at its first pass.
export function $k(tag: unknown, props: object, load?: string, own?: string | Outer, fed?: boolean | number, sent?: number): Part {
  if (typeof tag !== "function") throw new Error(`A component in this markup is ${tag === null ? "null" : typeof tag}, not a function.`);
  return (at, out) => {
    const outer = typeof own === "object" ? own : undefined;
    const start = load === "eager" ? undefined : load;
    const ctx = enter(at, tag.name, load, outer, own === "");
    const all = stateOf(at).late ? given(props, at) : props;
    // A component with nothing live in this usage tells by `own` that a parent needs it, so the space stands for one.
    const part = $t((tag as Component)(all, ctx, start, typeof own === "object" ? " " : own, (mayStartAlone(ctx) ? undefined : sent) ?? (fed && true)));
    const isPlace = start !== undefined && own === undefined;
    add(outer !== undefined ? map(part, (html) => outer.place(html, tag.name)) : isPlace ? map(part, (html) => settled(ctx, html)) : part, ctx, out);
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

// An address starts with a "/", so one after a "<" may end the element.
const closingAddress = /<\uE000a[0-9a-f]{12}\uE001/g;

function checkRaw(ctx: RenderContext, tag: string, file: string, start: number, end: number, given: string): string {
  const text = withoutHeads(given);
  const lower = text.toLowerCase().replace(closingAddress, `</${tag}`);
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
