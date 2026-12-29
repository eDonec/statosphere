import { classList, styleText } from "./attributes.ts";
import ss2006 from "../compiler/diagnostics/ss2006.ts";
import { enter, type Outer, type RenderContext, stateOf } from "./context.ts";
import { $tag } from "./spread.ts";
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

// In lower case alone, as the tables of elements and their attributes are.
const elementName = /^[a-z][a-z0-9-]*$/;

export interface HeldName {
  readonly name: string;
  readonly file: string;
  readonly start: number;
  readonly position: string;
}

// What a tag that is a name in the component holds: a component is called as it is, and the name of an element keeps the place of the tag.
// The element that a component writes where it is given none: its tag, and the attributes that `<Slot>` adds to.
class Own {
  readonly tag: unknown;
  readonly props: Readonly<Record<string, unknown>>;
  constructor(tag: unknown, props: Readonly<Record<string, unknown>>) {
    this.tag = tag;
    this.props = props;
  }
}

export const $own = (tag: unknown, props: Readonly<Record<string, unknown>>): Own => new Own(tag, props);

const tagOf = (value: unknown): unknown => (value instanceof Own ? value.tag : value);

type Props = Readonly<Record<string, unknown>>;

// The props of a given element under the names it has them by, or for the prop that the next component calls `to`.
export function $as(given: Props | null | undefined, from: string | undefined, to: string | undefined): Props {
  const end = from === undefined ? "" : `.${from}`;
  return Object.fromEntries(Object.entries(given ?? {}).flatMap(([name, value]) => (name.endsWith(end) ? [[`${name.slice(0, name.length - end.length)}${to === undefined ? "" : `.${to}`}`, value]] : [])));
}

const isNone = (value: unknown): boolean => value === undefined || value === null || value === false || value === "";

function joined(one: unknown, other: unknown, textOf: (value: unknown) => string, between: string): unknown {
  if (isNone(one)) return other;
  return isNone(other) ? one : `${textOf(one)}${between}${textOf(other)}`;
}

// What `<Slot>` writes: what it has itself, under what the given element has of its own.
export function $slot(added: Props, given: Props | undefined, prop: string | undefined, value: unknown, file: string, position: string): Props {
  const own = { ...(value instanceof Own ? value.props : {}), ...(prop === undefined ? {} : $as(given, prop, undefined)) };
  const all: Record<string, unknown> = Object.fromEntries(Object.entries(added).filter(([name]) => !name.includes(".")));
  if (own.use !== undefined && own.use !== null && all.use !== undefined && all.use !== null) {
    throw new Error(`${file}:${position}: Both the element in \`${prop ?? "of"}\` and this \`<Slot>\` have a behaviour in \`use\`, and an element has one. Leave \`use\` out on one of them, or write one behaviour that starts both.`);
  }
  for (const [name, one] of Object.entries(own)) {
    if (one === undefined || (name === "children" && one === null)) continue;
    if (name === "class") all.class = joined(one, all.class, classList, " ");
    else if (name === "style") all.style = joined(all.style, one, styleText, ";");
    else all[name] = one;
  }
  return all;
}

export function $held(given: unknown, file: string, start: number, position: string): unknown {
  const tag = tagOf(given);
  if (typeof tag === "function") return tag;
  if (typeof tag === "string" && elementName.test(tag)) return { name: tag, file, start, position } satisfies HeldName;
  if (tag instanceof Html) throw new Error(`${file}:${position}: This place takes the element that a component is given, and adds to it. The element came in a way the compiler does not follow. Write it where the component is used, such as \`render={<a href="/x" />}\`, and hand that prop on by its name.`);
  const found = typeof tag === "string" ? JSON.stringify(tag) : tag === null ? "null" : typeof tag === "object" ? "an object" : String(tag);
  throw new Error(`${file}:${position}: This tag holds ${found}, and takes a component or the name of an HTML element in lower case.`);
}

export const $at = Symbol("the render context");

type Helper = (...args: never[]) => Part;

export function $y(helper: Helper, ...args: readonly unknown[]): Part {
  return (ctx, out) => add(helper(...(args.map((arg) => (arg === $at ? ctx : arg)) as never[])), ctx, out);
}

// Carries the mark of a parent where nothing here is live: on the element there is, or on a template before what is none.
export function $bare(own: string | undefined, value: unknown, kind?: "element" | "guard"): unknown {
  if (own === undefined || own === "" || (kind === "guard" && value instanceof Html)) return value;
  return new Html(
    map($t(value), (html) => {
      const end = kind === "element" ? /^<[^\s/>]+/.exec(html)?.[0].length : undefined;
      return end === undefined ? `<template${own}></template>${html}` : html.slice(0, end) + own + html.slice(end);
    }),
  );
}

const named = new WeakMap<object, string>();

// Gives a component the name that a tag which may hold it knows it by.
export function $named<T extends object>(component: T, key: string): T {
  named.set(component, key);
  return component;
}

// The place in `keys` of what a tag holds: a component by its name, or the name of an element.
export function $which(given: unknown, keys: readonly string[], file: string, position: string): number {
  const tag = tagOf(given);
  const key = typeof tag === "function" ? named.get(tag) : tag;
  const found = typeof key === "string" ? keys.indexOf(key) : -1;
  if (found !== -1) return found;
  const nameOf = (known: string): string => (known.includes("#") ? `\`${known.split("#")[1]}\`` : JSON.stringify(known));
  const holds = typeof tag === "function" ? `a component that no page or component of the site gives it by name${tag.name === "" ? "" : `, \`${tag.name}\``}` : typeof tag === "string" ? JSON.stringify(tag) : String(tag);
  throw new Error(`${file}:${position}: This tag holds ${holds}. Client code of the component around it reaches the tag, so the compiler has to see each value where it is given. ${keys.some((known) => known !== "") ? `It has seen ${keys.map(nameOf).join(", ")}.` : "No page or component of the site gives it one that it can see."}`);
}

// Two tags of one component hold values that the compiler has seen, and never in one use.
export function $apart(tags: Readonly<Record<string, unknown>>, file: string, position: string): never {
  const held = Object.entries(tags).map(([tag, value]) => `\`${tag}\` holds ${typeof value === "function" ? `\`${value.name}\`` : JSON.stringify(value)}`);
  throw new Error(`${file}:${position}: ${held.join(" and ")}, and the compiler has seen no use that gives them together. Client code of the component around these tags reaches them, so each use has to name the values where it gives them.`);
}

// A parent reaches the element that carries its mark, and this one has nothing that takes what the parent passes.
export function $lost(own: string | undefined, file: string, position: string): void {
  if (own?.includes(" data-o=") === true) throw new Error(`${file}:${position}: a component around this one passes it state or a handler, and the compiler has seen no use with that which comes to this \`return\`. Give the props that lead here by their names where the component is used, not in an object.`);
}

type Component = (props: object, ctx: RenderContext, load?: string, own?: string, fed?: boolean | number) => unknown;

// `fed` says whether the live props have a value. `sent` has a bit for each of them that the list sends to a built row at its first pass.
export function $k(tag: unknown, props: object, load?: string, own?: string | Outer, fed?: boolean | number, sent?: number): Part {
  if (typeof tag === "object" && tag !== null) return (ctx, out) => add($tag(tag as HeldName, props as Readonly<Record<string, unknown>>, ctx), ctx, out);
  if (typeof tag !== "function") throw new Error(`A component in this markup is ${tag === null ? "null" : typeof tag}, not a function.`);
  return (at, out) => {
    const outer = typeof own === "object" ? own : undefined;
    const ctx = enter(at, tag.name, load, outer);
    // A component with nothing live in this usage tells by `own` that a parent needs it, so the space stands for one.
    const part = $t((tag as Component)(props, ctx, load, typeof own === "object" ? " " : own, sent ?? (fed && true)));
    add(outer === undefined ? part : map(part, (html) => outer.place(html, tag.name)), ctx, out);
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
