import ss1001 from "../compiler/diagnostics/ss1001.ts";
import ss2006 from "../compiler/diagnostics/ss2006.ts";
import { asWritten, enter, lentOf, mayStartAlone, type Outer, type TagPlace, type RenderContext, RenderProblem, settleLent, stateOf, spareMark, waitAt, waitingAt } from "./context.ts";
import { settled } from "./serialize.ts";
import { awaitUse, tagOf } from "./slot.ts";
import { $tag } from "./spread.ts";
import { inert, withoutHeads } from "./tokens.ts";
import { Refusal } from "./refusal.ts";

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
function refuseMarkup(value: unknown, file: string, position: string): void {
  if (value instanceof Html) throw new Refusal(`${file}:${position}: This place takes the element that a component is given, and adds to it. The element came in a way the compiler does not follow. Write it where the component is used, such as \`render={<a href="/x" />}\`, and hand that prop on by its name.`);
}

export function $held(given: unknown, file: string, start: number, position: string): unknown {
  const tag = tagOf(given);
  if (typeof tag === "function") return tag;
  if (typeof tag === "string" && elementName.test(tag)) return { name: tag, file, start, position } satisfies HeldName;
  refuseMarkup(tag, file, position);
  const found = typeof tag === "string" ? JSON.stringify(tag) : tag === null ? "null" : typeof tag === "object" ? "an object" : String(tag);
  throw new Refusal(`${file}:${position}: This tag holds ${found}, and takes a component or the name of an HTML element in lower case.`);
}

export const $at = Symbol("the render context");

type Helper = (...args: never[]) => Part;

export function $y(helper: Helper, ...args: readonly unknown[]): Part {
  return (ctx, out) => add(helper(...(args.map((arg) => (arg === $at ? ctx : arg)) as never[])), ctx, out);
}

// Carries the mark of a parent where nothing here is live: on the element there is, or on a template before what is none.
export function $bare(ctx: RenderContext, own: string | undefined, value: unknown, kind?: "element" | "guard"): unknown {
  if (own === undefined || own === "" || (kind === "guard" && value instanceof Html)) return value;
  return new Html(
    map($t(value), (html) => {
      const end = kind === "element" ? /^<[^\s/>]+/.exec(html)?.[0].length : undefined;
      const spare = spareMark(ctx, own, end === undefined);
      return end === undefined ? `${spare ?? `<template${own}></template>`}${html}` : html.slice(0, end) + (spare ?? own) + html.slice(end);
    }),
  );
}

const named = new WeakMap<object, string>();

// Gives a component the name that a tag which may hold it knows it by.
export function $named<T extends object>(component: T, key: string): T {
  named.set(component, key);
  return component;
}

const howToGive = "Give it a function that is written at that place, or one that is declared by a name, `const box = (props) => <div {...props} />`, and not the result of a call or a field of an object. Or give it an element.";

// The place in `keys` of what a tag holds: a component by its name, or the name of an element.
// A tag that is a call says where it stands too, because a function that makes no element is the fault of the one that gives it.
export function $which(given: unknown, keys: readonly string[], file: string, position: string, call?: readonly [component: string, prop: string, start: number, end: number]): number {
  const tag = tagOf(given);
  const key = typeof tag === "function" ? named.get(tag) : tag;
  const found = typeof key === "string" ? keys.indexOf(key) : -1;
  if (found !== -1) return found;
  refuseMarkup(tag, file, position);
  const nameOf = (known: string): string => (known.includes("#") ? `\`${known.split("#")[1]}\`` : JSON.stringify(known));
  const seen = keys.some((known) => known !== "") ? `It has seen ${keys.filter((known) => known !== "").map(nameOf).join(", ")}.` : "No page or component of the site gives it one that it can see.";
  if (call !== undefined && typeof tag === "function") {
    const [component, prop, start, end] = call;
    throw new RenderProblem({ file, start, end, code: ss1001.code, severity: ss1001.severity, message: `${ss1001.message(component, prop, true)} ${seen}`, fix: ss1001.fix(component, prop, true) });
  }
  const holds = typeof tag === "function" ? `a component that no page or component of the site gives it by name${tag.name === "" ? "" : `, \`${tag.name}\``}` : typeof tag === "string" ? JSON.stringify(tag) : String(tag);
  throw new Refusal(`${file}:${position}: This tag holds ${holds}. Client code of the component around it reaches the tag, so the compiler has to see each value where it is given. ${seen}${typeof tag === "function" ? ` ${howToGive}` : ""}`);
}

// Two tags of one component hold values that the compiler has seen, and never in one use.
export function $apart(tags: Readonly<Record<string, unknown>>, file: string, position: string): never {
  const held = Object.entries(tags).map(([tag, value]) => `\`${tag}\` holds ${typeof value === "function" ? `\`${value.name}\`` : JSON.stringify(value)}`);
  throw new Refusal(`${file}:${position}: ${held.join(" and ")}, and the compiler has seen no use that gives them together. Client code of the component around these tags reaches them, so each use has to name the values where it gives them.`);
}

// Stands for a mark in a component that is the root of another, which passes it something.
export const passing = "  ";

export const $passes = (outer: Outer): Outer => ({ ...outer, passes: true });

// A parent reaches the element that carries its mark, and this one has nothing that takes what the parent passes.
export function $lost(own: string | undefined, file: string, position: string): void {
  if (own === passing || own?.includes(" data-o=") === true) throw new Refusal(`${file}:${position}: a component around this one passes it state or a handler, and the compiler has seen no use with that which comes to this \`return\`. Give the props that lead here by their names where the component is used, not in an object. In a library that use has to be in the library itself.`);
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
export function $k(tag: unknown, props: object, load?: string, own?: string | Outer, fed?: boolean | number, sent?: number, place?: TagPlace): Part {
  if (typeof tag === "object" && tag !== null) return (ctx, out) => add($tag(tag as HeldName, props as Readonly<Record<string, unknown>>, ctx), ctx, out);
  if (typeof tag !== "function") throw new Refusal(`A component in this markup is ${tag === null ? "null" : typeof tag}, not a function.`);
  return (at, out) => {
    const outer = typeof own === "object" ? own : undefined;
    const start = load === "eager" ? undefined : load;
    const ctx = enter(at, tag.name, load, outer, own === "");
    // The one that a component returns has the `load` of that component, and no place of its own.
    const late = place !== undefined && start !== undefined ? ([tag.name, place] as const) : load === "eager" ? undefined : waitingAt(at);
    if (late !== undefined) waitAt(ctx, late);
    const all = stateOf(at).late ? given(props, at) : props;
    // A component with nothing live in this usage tells by `own` that a parent needs it, so the space stands for one.
    const made = (tag as Component)(all, ctx, start, typeof own === "object" ? (own.passes === true ? passing : " ") : own, (mayStartAlone(ctx) ? undefined : sent) ?? (fed && true));
    const written = (value: unknown): Part => (lentOf(ctx) === undefined ? $t(value) : map($t(value), (html) => settleLent(ctx, html)));
    const part = awaitUse(props, made instanceof Promise ? later(made, written) : written(made));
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
    if (end === undefined) throw new Refusal("A component in the row of a list returned something other than one host element.");
    return html.slice(0, end) + mark.join("") + html.slice(end);
  });
}

export function $n(held: unknown, members: readonly string[], file: string, position: string): string {
  const value = tagOf(held);
  refuseMarkup(value, file, position);
  const found = members.find((member) => member === value);
  if (found !== undefined) return found;
  if (typeof value === "function") throw new Refusal(`${file}:${position}: This tag holds a function that the compiler did not see where it is given${value.name === "" ? "" : `, \`${value.name}\``}. A script of the component around it reaches the tag, so each value has to be seen. ${howToGive}`);
  const given = typeof value === "string" ? JSON.stringify(value) : typeof value;
  const allowed = members.map((member) => JSON.stringify(member)).join(" or ");
  throw new Refusal(`${file}:${position}: The value of this tag is ${given}, which its type does not allow. It can be ${allowed}.`);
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
