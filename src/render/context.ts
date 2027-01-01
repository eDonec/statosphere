import type { Link, SiteInfo, Usage } from "../build/protocol.ts";
import type { Diagnostic } from "../compiler/diagnostics/index.ts";
import ss1330 from "../compiler/diagnostics/ss1330.ts";
import ss1900 from "../compiler/diagnostics/ss1900.ts";
import ss2020 from "../compiler/diagnostics/ss2020.ts";
import ss2022 from "../compiler/diagnostics/ss2022.ts";
import ss2026, { type Held } from "../compiler/diagnostics/ss2026.ts";
import ss2030 from "../compiler/diagnostics/ss2030.ts";
import ss2050 from "../compiler/diagnostics/ss2050.ts";
import ss2070 from "../compiler/diagnostics/ss2070.ts";
import { rootlessLoad } from "../compiler/rootless-load.ts";
import { tell } from "./changed.ts";
import { readFrom } from "./comparison.ts";
import { $given, isDeclared } from "./handlers.ts";
import { mergeHead } from "./head.ts";
import { add, Html, join, type Part } from "./html.ts";
import type { Tag } from "./scan.ts";
import { givenAt, type Island } from "./serialize.ts";
import { byteLength, rowId } from "./tokens.ts";
import { Refusal } from "./refusal.ts";

export interface RenderContext {
  id(): string;
  used(file: string, library?: string): void;
  readonly site: SiteInfo;
}

export interface HeadEntry {
  key: string | null;
  html: string;
}

interface Names {
  readonly name: string;
  readonly above: Names | undefined;
  readonly waits?: ReadonlySet<string>;
  // Whether the component above hands it the `load` of its own use.
  readonly handed?: boolean;
  // The module of the component, once it runs.
  file?: string;
}

export class Context {
  readonly name: string;
  readonly id: string | undefined;
  readonly fallback: readonly unknown[];

  constructor(name: string, id: string | undefined, fallback: readonly unknown[]) {
    this.name = name;
    this.id = id;
    this.fallback = fallback;
  }
}

interface Provided {
  readonly context: Context;
  readonly value: unknown;
  readonly root: Root | undefined;
  readonly outside: boolean;
  // Its value stays as the build wrote it, so the browser has no provider here.
  readonly still?: boolean;
  // Where it is false the build has no value yet for some of its fields.
  readonly fed?: boolean;
  // The fields that follow state, where not every one does.
  readonly moves?: string | undefined;
  readonly above: Provided | undefined;
}

// The ids of the scopes that are open where something is written: those of the components with no element of their own.
interface Scopes {
  readonly ids: readonly string[];
  readonly above: Scopes | undefined;
}

export class RenderProblem extends Error {
  readonly diagnostic: Diagnostic;
  constructor(diagnostic: Diagnostic) {
    super(diagnostic.message);
    this.diagnostic = diagnostic;
  }
}

// What a live component writes on the element of the component it returns, and the ids of the components that share it.
export interface Outer {
  readonly id: string;
  readonly inner: string[];
  // The component gives state or a handler to the one it returns.
  readonly passes?: boolean;
  // One around the element gives something to the one it returns, whatever that takes.
  readonly hands?: boolean;
  readonly lent?: Lent | undefined;
  place(html: string, name: string): string;
}

// The root of a live component, and the ids of the late roots around it that start before it.
export interface Root {
  readonly id: string;
  readonly load: string | undefined;
  readonly waits: Set<string>;
  readonly place?: Place;
  // The root that its own markup is part of.
  readonly above?: Root | undefined;
  // Whether it is a template before what the component writes, and no element around it.
  isAnchor?: boolean;
  // Of a component that only holds functions for others: whether a script takes one from it. It is a root only then.
  lent?: Lent;
  readonly write?: () => string;
}

interface Lent {
  isUsed: boolean;
  readonly cuts: number[];
  // The components on its element that are live only for the sake of others there. They are of the page where it is a root.
  readonly links: string[];
}

// The place of a component that has a `load` and nothing to start itself. It is written only where something inside waits for it.
interface Place {
  readonly above: Root | undefined;
  isUsed: boolean;
}

// What stands in a root with no element has nothing around it to find that root by, so it waits for what the root waits for.
const waitedFor = (root: Root): readonly string[] => (root.isAnchor === true ? [...root.waits] : [root.id]);

const isLate = (root: Root | undefined): root is Root => root !== undefined && (root.load !== undefined || root.waits.size > 0);

// The row template that a component is written for: the lists around it, by their place in the source, and whether its new rows get ids.
// What forms without a new row in any list were given, by the place of the form.
export type Seen = Map<string, string[]>;

export interface Template {
  readonly lists: readonly string[];
  readonly ids: boolean;
  readonly seen?: Seen | undefined;
}

class Frame implements RenderContext {
  readonly page: PageContext;
  readonly names: Names | undefined;
  // The root that the markup rendered here belongs to, which a component changes when it writes its own.
  root: Root | undefined;
  readonly waits: Set<string>;
  readonly inRow: boolean;
  readonly provided: Provided | undefined;
  readonly outer: Outer | undefined;
  readonly scopes: Scopes | undefined;
  readonly template: Template | undefined;

  constructor(page: PageContext, names?: Names, root?: Root, provided?: Provided, outer?: Outer, scopes?: Scopes, template?: Template, waits = new Set<string>(), inRow = false) {
    this.page = page;
    this.names = names;
    this.root = root;
    this.waits = waits;
    this.inRow = inRow;
    this.provided = provided;
    this.outer = outer;
    this.scopes = scopes;
    this.template = template;
  }

  get site(): SiteInfo {
    return this.page.site;
  }

  id(): string {
    if (this.template?.ids === false) {
      throw new Refusal(`\`<${this.names?.name}>\` calls \`$id\` in a row of a client list and is given to the row in a way the compiler does not follow. Write the component in the row itself.`);
    }
    return this.page.id() + rowId.repeat(this.template?.lists.length ?? 0);
  }

  used(file: string, library?: string): void {
    if (this.names !== undefined) this.names.file = file;
    this.page.used(file);
    if (library !== undefined && !this.page.libraries.has(library)) this.page.libraries.set(library, file);
  }
}

type Addresses = Pick<ReadonlyMap<string, string>, "get">;

interface Captured {
  component: string;
  json: string;
  written: string;
}

const strategyOf = (load: string): string => load.replace(/:.*/s, load.startsWith("interact:") ? "-by" : "");

class PageContext {
  readonly site: SiteInfo;
  readonly addresses: Addresses;
  ids = 0;
  readonly heads: (readonly HeadEntry[])[] = [];
  readonly stylesheets = new Set<string>();
  readonly libraries = new Map<string, string>();
  readonly links: Link[] = [];
  readonly diagnostics: Diagnostic[] = [];
  readonly reflected = new Set<string>();
  readonly components = new Map<string, { loads: Set<string>; name: string; file: string }>();
  readonly inner = new Map<string, Set<string>>();
  // The names of the components that stand on one element with another, for a message about them.
  readonly named = new Map<string, string>();
  readonly captures: string[] = [];
  // By component, the inner ones of a shared root too, which `components` leaves out because the page entry starts only the outermost.
  readonly captureBytes = new Map<string, number>();
  readonly instances: Captured[] = [];
  // Whether a side of a branch holds a root that starts when the page shows it.
  branches = false;
  // The behaviours of the page, and whether one is on the root of a live component.
  readonly behaviours = new Set<string>();
  shared = false;
  // The lists whose rows may hold an id, by their markers, and whether the template of one does.
  readonly numbered = new Map<string, boolean>();
  // The roots that stand in a side or a row of a template, and those of them that have another inside.
  readonly made = new Set<string>();
  readonly around = new Set<string>();
  // Whether a root has a `load`, and whether another waits for one.
  late = false;
  nested = false;
  cuts = 0;
  holes: Set<string> | undefined;
  readonly inline: { scripts: string[]; styles: string[] } = { scripts: [], styles: [] };

  constructor(site: SiteInfo, addresses: Addresses) {
    this.site = site;
    this.addresses = addresses;
  }

  id(): string {
    this.ids += 1;
    return token("i", this.ids);
  }

  used(file: string): void {
    this.stylesheets.add(file);
  }

  root(id: string, load: string | undefined, name: string, file: string, waits = false): void {
    const component = this.components.get(id) ?? { loads: new Set(), name, file };
    this.shares(id);
    component.loads.add(load === undefined ? (waits ? "within" : "eager") : strategyOf(load));
    this.components.set(id, component);
  }

  holds(id: string, inner: string): void {
    this.inner.set(id, (this.inner.get(id) ?? new Set()).add(inner));
  }

  place(id: string, load: string, name: string): void {
    const component = this.components.get(id) ?? { loads: new Set(), name, file: "" };
    component.loads.add(strategyOf(load));
    this.components.set(id, component);
  }

  shares(id: string): void {
    this.captureBytes.set(id, this.captureBytes.get(id) ?? 0);
  }

  captured(id: string, json: string, written: string): void {
    this.captures.push(json);
    this.instances.push({ component: id, json, written });
    this.captureBytes.set(id, (this.captureBytes.get(id) ?? 0) + byteLength(json));
  }
}

export function token(kind: "i" | "h", n: number): string {
  return `${kind}${n}`;
}

const tokenForm = /\uE000(?:([ih])([1-9][0-9]*)|a([0-9a-f]{12}))\uE001/y;

interface Token {
  kind: string;
  n: number;
  asset: string;
  start: number;
  end: number;
}

// `indexOf` between the tokens: a pattern that looks for them itself reads a page of text several times slower.
function tokensIn(text: string): Token[] {
  const found: Token[] = [];
  for (let start = text.indexOf("\uE000"); start !== -1; start = text.indexOf("\uE000", start + 1)) {
    tokenForm.lastIndex = start;
    const match = tokenForm.exec(text);
    if (match !== null) found.push({ kind: match[1] ?? "a", n: Number(match[2]), asset: match[3] ?? "", start, end: tokenForm.lastIndex });
  }
  return found;
}

function frameOf(ctx: RenderContext): Frame {
  if (!(ctx instanceof Frame)) throw new Refusal("A render context must come from createContext.");
  return ctx;
}

export const fileOf = (ctx: RenderContext): string => frameOf(ctx).names?.file ?? "";

export function $f(ctx: RenderContext, file: string): string {
  ctx.used(file);
  return "";
}

export function stateOf(ctx: RenderContext): PageContext {
  return frameOf(ctx).page;
}

export const nameIn = (ctx: RenderContext): string => frameOf(ctx).names?.name ?? "";

export const outerOf = (ctx: RenderContext): Outer | undefined => frameOf(ctx).outer;

// Whether a live component returns the one that is written here.
export const $inner = (ctx: RenderContext): boolean => outerOf(ctx) !== undefined;

export function enter(ctx: RenderContext, name: string, load: string | undefined, outer?: Outer, inRow = false): RenderContext {
  const { page, names, root, provided, scopes, template, waits } = frameOf(ctx);
  const isEager = load === "eager" && outer === undefined;
  if (load !== undefined && load !== "eager") page.late = true;
  const own = outer === undefined ? new Set<string>() : waits;
  const handed = load !== undefined && (outer !== undefined || (names?.waits === waits && root?.waits !== waits));
  return new Frame(page, { name, above: names, waits: own, handed }, isEager ? undefined : root, provided, outer, scopes, template, own, inRow);
}

function provide(ctx: RenderContext, given: Omit<Provided, "above">): RenderContext {
  const { page, names, root, provided, scopes, template } = frameOf(ctx);
  return new Frame(page, names, root, { ...given, above: provided }, undefined, scopes, template);
}

// Renders markup where it is placed, as part of the root of the one that wrote it.
export function asWritten(ctx: RenderContext, author: RenderContext): RenderContext {
  const { page, names, provided, scopes, template } = frameOf(ctx);
  return new Frame(page, names, frameOf(author).root, provided, undefined, scopes, template);
}

// The ids that a root waits for: those its component reads from, and the late root its markup belongs to.
export function waitsOf(ctx: RenderContext, isBehaviour: boolean): ReadonlySet<string> {
  const { page, root, waits } = frameOf(ctx);
  const all = isBehaviour ? new Set<string>() : waits;
  if (isLate(root)) {
    for (const id of waitedFor(root)) all.add(id);
    if (root.place !== undefined) root.place.isUsed = true;
  }
  if (all.size > 0) page.nested = true;
  return all;
}

// The ids that the root of the component itself waits for, asked before it is written or after.
export function ownWaits(ctx: RenderContext): ReadonlySet<string> {
  const { root, waits } = frameOf(ctx);
  return root?.waits === waits ? waits : waitsOf(ctx, false);
}

export function ownRoot(ctx: RenderContext, id: string, load: string | undefined): void {
  const frame = frameOf(ctx);
  ownWaits(ctx);
  frame.root = { id, load, waits: frame.waits, above: frame.root };
}

const placeToken = "\uE000w\uE001";

export function $late(ctx: RenderContext, id: string, load: string | undefined, own: string | undefined): string {
  if (load === undefined || own !== undefined) return "";
  const frame = frameOf(ctx);
  frame.root = { id: `-${id}`, load, waits: frame.waits, place: { above: frame.root, isUsed: false } };
  return placeToken;
}

// Whether what is written in a component may start before the live root around it, because that one fails to.
export const mayStartAlone = (ctx: RenderContext): boolean => isLate(frameOf(ctx).root);

// A behaviour on the element of such a component is its script, and takes the place over.
export function takePlace(ctx: RenderContext, id: string, load: string | undefined): string | undefined {
  const frame = frameOf(ctx);
  const { root } = frame;
  if (root?.place === undefined || root.waits !== frame.waits) return undefined;
  frame.root = root.place.above;
  waitsOf(ctx, false);
  frame.root = { id, load: load ?? root.load, waits: frame.waits };
  return load ?? root.load;
}

// Whether the component of this frame wrote a root, or a place that may become one.
export function hasRoot(ctx: RenderContext, html: string): boolean {
  const { root, waits } = frameOf(ctx);
  return root?.waits === waits && (root.place === undefined || html.includes(placeToken));
}

export function settlePlace(ctx: RenderContext, html: string, write: (root: Root, waits: ReadonlySet<string>) => string): string {
  if (!html.includes(placeToken)) return html;
  const frame = frameOf(ctx);
  const { root } = frame;
  if (root?.place?.isUsed !== true) return html.replace(placeToken, "");
  frame.root = root.place.above;
  const waits = waitsOf(ctx, false);
  frame.root = root;
  return html.replace(placeToken, () => write(root, waits));
}

const lentToken = "\uE000l\uE001";
const lentPlace = new RegExp(`(<template)?${lentToken}(?: data-x="[^"]*")?(?: data-o="([^"]*)")?(?:></template>)?`, "g");
// The mark of a child that was left out, which its parent writes again when it is a root after all.
const markToken = /(?: (?=\uE000m))?\uE000([mt])([a-z]+)([0-9]+)\uE001/g;

// In a tag a space goes before it, which would else belong to the name of the tag.
const leftOut = (mark: string, isTemplate: boolean): string => (isTemplate ? `\uE000t${mark}\uE001` : ` \uE000m${mark}\uE001`);

// Whether the parent whose mark is on a component, if any, may be left out as well. The marks of a giver inside itself would be mixed up.
function isLentBy(around: Root | undefined, giver: string | undefined, own: string | undefined): boolean {
  const mark = own === undefined ? undefined : /^ data-o="([a-z]+)[0-9]+"$/.exec(own)?.[1];
  let isFound = own === undefined;
  for (let root = around; root !== undefined; root = root.above) {
    if (root.id === giver || (root.id === mark && root.lent === undefined)) return false;
    isFound ||= root.id === mark;
  }
  return isFound;
}

function mayLend(ctx: RenderContext, id: string, load: string | undefined, own: string | undefined, gives: boolean): boolean {
  const { root, names, outer } = frameOf(ctx);
  return load === undefined && isLentBy(root, gives ? id : undefined, own) && names !== undefined && outer === undefined && !isLate(root);
}

// The same for a component whose root is the element of the one it returns.
export function lendOuter(ctx: RenderContext, id: string, load: string | undefined, own: string | undefined, gives: boolean): Lent | undefined {
  if (!mayLend(ctx, id, load, own, gives)) return undefined;
  const frame = frameOf(ctx);
  const lent = { isUsed: false, cuts: [], links: [] };
  frame.root = { id, load, waits: frame.waits, lent, above: frame.root };
  return lent;
}

const ownMark = /^ data-o="([a-z]+[0-9]+)"$/;

// The mark of a parent on what takes nothing from it here. It is no reason for the parent to be a root.
export function spareMark(ctx: RenderContext, own: string, isTemplate = false): string | undefined {
  const mark = ownMark.exec(own)?.[1];
  return mark !== undefined && isLentBy(frameOf(ctx).root, undefined, own) ? leftOut(mark, isTemplate) : undefined;
}

export const $unheld = (ctx: RenderContext, own: string | undefined): string | undefined => (own === undefined ? "" : spareMark(ctx, own));

export function $lend(ctx: RenderContext, id: string, load: string | undefined, own: string | undefined, gives: boolean, write: (data?: Island) => string, data?: Island, arrived = true): string {
  const frame = frameOf(ctx);
  if (!arrived || !mayLend(ctx, id, load, own, gives)) return write(data);
  // Its markup is written before its root, so a data island after it comes too late.
  frame.root = { id, load, waits: frame.waits, lent: { isUsed: false, cuts: [], links: [] }, write: () => write(), above: frame.root };
  return lentToken;
}

// A space goes before the first, which would else belong to the name of the tag it stands in.
const cutAt = (n: number, isEnd: boolean): string => (isEnd ? `\uE000d${n}\uE001` : ` \uE000c${n}\uE001`);

// What only the script of a lent root looks for: it goes with the root where that is left out.
export function $marks(ctx: RenderContext, part: string): string;
export function $marks(ctx: RenderContext, part: Part): Part;
export function $marks(ctx: RenderContext, part: Part): Part {
  const lent = lentOf(ctx);
  if (lent === undefined || part === "") return part;
  const page = stateOf(ctx);
  page.cuts += 1;
  lent.cuts.push(page.cuts);
  return join([cutAt(page.cuts, false), part, cutAt(page.cuts, true)]);
}

function settleCuts(html: string, { isUsed, cuts }: Lent): string {
  let text = html;
  for (const n of cuts) {
    const [start, end] = [cutAt(n, false), cutAt(n, true)];
    const from = text.indexOf(start);
    if (from === -1) continue;
    const to = text.indexOf(end, from);
    text = text.slice(0, from) + (isUsed ? text.slice(from + start.length, to) : "") + text.slice(to + end.length);
  }
  return text;
}

const holdsMarks = (html: string, ids: readonly string[]): boolean => ids.some((id) => ["r", "t", "o", "x"].some((kind) => html.includes(` data-${kind}="${id}`)));

export function lentOf(ctx: RenderContext): Root["lent"] {
  const { root, waits } = frameOf(ctx);
  return root?.waits === waits ? root.lent : undefined;
}

// Writes the root where a script inside takes from it or a child has its mark, and leaves it out of the page where none does.
export function settleLent(ctx: RenderContext, html: string): string {
  const { root } = frameOf(ctx);
  if (root?.lent === undefined) return html;
  root.lent.isUsed ||= html.includes(` data-o="${root.id}`) || holdsMarks(settleCuts(html, { ...root.lent, isUsed: false }), root.lent.links);
  const { isUsed } = root.lent;
  const inner = settleCuts(html, root.lent).replace(markToken, (token, kind: string, id: string, n: string) => {
    if (id !== root.id) return token;
    return !isUsed ? "" : kind === "t" ? `<template data-o="${id}${n}"></template>` : ` data-o="${id}${n}"`;
  });
  if (!isUsed) return inner.replace(lentPlace, (_, template?: string, own?: string) => (own === undefined ? "" : leftOut(own, template !== undefined)));
  const [first = "", ...rest] = inner.split(lentToken);
  return first + (root.write?.() ?? "") + rest.join("");
}

export const templateOf = (ctx: RenderContext): Template | undefined => frameOf(ctx).template;

// Whether what is written stands in the page, and not in a template that the browser shows or copies later.
export const $shown = (ctx: RenderContext): boolean => templateOf(ctx) === undefined;

export function inTemplate(ctx: RenderContext, template: Template): RenderContext {
  const { page, names, root, provided, scopes } = frameOf(ctx);
  return new Frame(page, names, root, provided, undefined, scopes, template);
}

function contextOf(value: unknown, what: string, file: string, position: string): Context {
  if (value instanceof Context) return value;
  const given = value === null ? "null" : typeof value;
  throw new Refusal(`${file}:${position}: ${what} is ${given}, not a context. A context is made by \`$context\` or \`$context.live\`.`);
}

export function $x(name: string, id: string | undefined, ...fallback: readonly unknown[]): Context {
  return new Context(name, id, fallback);
}

export function $p(ctx: RenderContext, context: unknown, value: unknown, { html }: Html, file: string, position: string, still = false, fed = true, moves?: string): Part {
  const provided = contextOf(context, "What stands before `.Provider`", file, position);
  const { root } = frameOf(ctx);
  if (typeof html === "string") return html;
  return (at, out) => add(html, provide(at, { context: provided, value, root, outside: false, still, fed, moves }), out);
}

export function $o(contexts: readonly Context[], { html }: Html): Html {
  if (typeof html === "string") return new Html(html);
  return new Html((at, out) => add(html, contexts.reduce((ctx, context) => provide(ctx, { context, value: undefined, root: undefined, outside: true }), at), out));
}

function isOpen({ scopes, provided }: Frame, id: string): boolean {
  for (let at = scopes; at !== undefined; at = at.above) if (at.ids.includes(id)) return true;
  let found = provided;
  while (found !== undefined && (found.context.id !== id || found.still === true)) found = found.above;
  return found?.outside === false;
}

// A component may hand its `load` on to the one it returns, so the use is the outermost of those.
export function refuseLoad(ctx: RenderContext): never {
  const { names } = frameOf(ctx);
  let use = names;
  while (use?.handed === true && use.above !== undefined) use = use.above;
  const tag = use?.name ?? "";
  const author = use?.above;
  const what = `The \`load\` attribute on \`<${tag}>\`${author === undefined ? "" : ` in \`<${author.name}>\``}, which ${use === names ? "" : `comes to \`<${names?.name}>\` and `}has no element of its own in this use,`;
  const args = [what, ...rootlessLoad(tag)] as const;
  throw new RenderProblem({ file: author?.file ?? names?.file ?? "", start: 0, end: 0, code: ss1900.code, severity: ss1900.severity, message: ss1900.message(...args), fix: ss1900.fix(...args) });
}

// A component with no element of its own: its template, its children, and where the same scope is open around it, the template that ends it.
export function $anchor(names: string | undefined, attributes: Html, { html }: Html): Html {
  if (names === undefined) return new Html(html);
  const ids = names.split(" ");
  return new Html((at, out) => {
    const frame = frameOf(at);
    const { page, names, root, provided, scopes, template } = frame;
    if (root?.waits === frame.waits) {
      if (root.load !== undefined) refuseLoad(at);
      root.isAnchor = true;
    }
    const again = ids.filter((id) => isOpen(frame, id));
    const lent = root?.waits === frame.waits && root.lent !== undefined ? lentToken : "";
    add(["<template", attributes.html, "></template>"], at, out);
    add(html, new Frame(page, names, root, provided, undefined, { ids, above: scopes }, template), out);
    if (again.length > 0) add(`<template${lent} data-x="${again.map((id) => `/${id}`).join(" ")}"></template>`, at, out);
  });
}

const providerOf = (ctx: RenderContext, wanted: Context): Provided | undefined => {
  let found = frameOf(ctx).provided;
  while (found !== undefined && found.context !== wanted) found = found.above;
  return found;
};

// Whether a reader here gets a value that never changes: that of a provider that follows nothing, or the fallback.
// A script that `takes` a function finds it at the provider alone.
export function $rests(ctx: RenderContext, context: Context, takes = false): boolean {
  const found = providerOf(ctx, context);
  if (found === undefined || found.outside || found.still === true) return true;
  const lent = found.root?.lent;
  if (lent === undefined) return false;
  if (takes) lent.isUsed = true;
  return !takes;
}

export type TagPlace = readonly [file: string, start: number, end: number];

type Waiting = readonly [name: string, place: TagPlace];
// By the component that waits. The frames inside it share its names, and what it makes itself later is in a template of its own.
const waiting = new WeakMap<object, { late: Waiting; template: Template | undefined }>();

// A component with a `load`, and what stands in it and waits with it.
export function waitingAt(ctx: RenderContext): Waiting | undefined {
  const { names, template } = frameOf(ctx);
  const found = names === undefined ? undefined : waiting.get(names);
  return found?.template === template ? found?.late : undefined;
}
export function waitAt(ctx: RenderContext, late: Waiting): void {
  const { names, template } = frameOf(ctx);
  if (names !== undefined) waiting.set(names, { late, template });
}

// The markup shows a live prop, which has no value in a side or a row that the browser makes.
export function $shows(ctx: RenderContext, got: unknown): void {
  const late = waitingAt(ctx);
  if (late !== undefined && got === false) refuseWait(...late);
}

function moves(ctx: RenderContext, context: Context, reads: string): boolean {
  const followed = providerOf(ctx, context)?.moves?.split(" ");
  return followed === undefined || reads.split(" ").some((name) => followed.includes(name));
}

function refuseWait(name: string, [file, start, end]: TagPlace): never {
  throw new RenderProblem({ file, start, end, code: ss1330.code, severity: ss1330.severity, message: ss1330.message(name), fix: ss1330.fix(name) });
}

export const $fills = (ctx: RenderContext, context: Context): boolean => providerOf(ctx, context)?.fed !== false;

// The script reads a field that is a function, and this instance has no provider to take one from.
export function $plain(ctx: RenderContext, value: unknown, file: string, start: number, context: string, field: string, place: string): unknown {
  if (typeof value !== "function") return value;
  const args = ["a function", "", nameIn(ctx), undefined, { component: nameIn(ctx), context, field, place }] as const;
  reportOnce(ctx, { file, start, end: start, code: ss2020.code, severity: ss2020.severity, message: ss2020.message(...args), fix: ss2020.fix(...args) });
  return null;
}

function report(ctx: RenderContext | undefined, diagnostic: Diagnostic): void {
  if (ctx === undefined) throw new RenderProblem(diagnostic);
  reportOnce(ctx, diagnostic);
}

// A member of a module object that the browser calls as well, given by one of these names.
export function $member<Value>(ctx: RenderContext | undefined, value: Value, names: readonly (readonly [unknown, ...string[]])[], file: string, start: number, end: number, text: string, tag: string, prop: string, isCalled = false): Value {
  if (typeof value !== "function" || names.some((name) => isDeclared(value, name))) return value;
  const again = { text, tag, prop, isCalled };
  if (ctx !== undefined) {
    for (const [base, ...keys] of names) {
      let at: unknown = base;
      for (const key of keys) {
        tell(at);
        at = (at as Record<string, unknown> | undefined)?.[key];
      }
    }
  }
  const found: Diagnostic = { file, start, end, code: ss2022.code, severity: ss2022.severity, message: ss2022.message(again), fix: ss2022.fix(again) };
  readFrom.set(found, names.map(([base]) => base));
  report(ctx, found);
  return value;
}

// Leaves out a function that a use gives in an object, which the browser would call and does not have.
export function $loose<Value>(ctx: RenderContext | undefined, value: Value, base: unknown, held: Held, file: string, start: number, end: number): Value {
  const { props, spread } = held;
  const at = spread ? (value as Record<string, unknown> | undefined) : { [props[0] as string]: value };
  const found = props.filter((prop) => typeof at?.[prop] === "function" && at[prop] !== $given);
  if (found.length === 0) return value;
  const place = givenAt(spread ? value : base);
  const args = [ctx === undefined ? "" : nameIn(ctx), { ...held, prop: found[0] as string }] as const;
  report(ctx, { file: place?.[0] ?? file, start: place?.[1] ?? start, end: place?.[1] ?? end, code: ss2026.code, severity: ss2026.severity, message: ss2026.message(...args), fix: ss2026.fix(...args) });
  return (spread ? { ...at, ...Object.fromEntries(found.map((prop) => [prop, undefined])) } : undefined) as Value;
}

// A use gives a function that only the build can call, and what the function takes changes in the browser.
export function $both(ctx: RenderContext, file: string, start: number, end: number, prop: string, reads: string): never {
  const names: string[] = [];
  for (let at = frameOf(ctx).names; at !== undefined; at = at.above) names.unshift(at.name);
  const args = [names, prop, reads] as const;
  throw new RenderProblem({ file, start, end, code: ss2070.code, severity: ss2070.severity, message: ss2070.message(...args), fix: ss2070.fix(...args) });
}

export function $get(ctx: RenderContext, context: unknown, file: string, start: number, end: number, position: string, reads?: string): unknown {
  const wanted = contextOf(context, "The argument of `$use`", file, position);
  const late = waitingAt(ctx);
  if (late !== undefined && reads !== undefined && templateOf(ctx) !== undefined && !$rests(ctx, wanted) && moves(ctx, wanted, reads)) refuseWait(...late);
  const frame = frameOf(ctx);
  const found = providerOf(ctx, wanted);
  const at = { file, start, end };
  if (found !== undefined && !found.outside) {
    const { root } = found;
    if (wanted.id !== undefined && isLate(root) && found.still !== true) {
      const args = [frame.names?.name ?? "A component", wanted.name] as const;
      const ids = waitedFor(root);
      if (!frame.inRow) for (const id of ids) frame.waits.add(id);
      else if (frame.root !== root && !ids.every((id) => frame.root?.waits.has(id) === true)) reportOnce(ctx, { ...at, code: ss2030.code, severity: ss2030.severity, message: ss2030.message(...args), fix: ss2030.fix(...args) });
    }
    return found.value;
  }
  if (wanted.fallback.length > 0) return wanted.fallback[0];
  const stack: string[] = [];
  for (let names = frame.names; names !== undefined; names = names.above) stack.unshift(names.name);
  const args = [wanted.name, stack, found !== undefined] as const;
  throw new RenderProblem({ ...at, code: ss2050.code, severity: ss2050.severity, message: ss2050.message(...args), fix: ss2050.fix(...args) });
}

export function noteMade(ctx: RenderContext, tags: readonly Tag[]): void {
  const { made, around } = stateOf(ctx);
  for (const { attributes, within } of tags) {
    const id = attributes.get("data-c");
    if (id === undefined) continue;
    made.add(id);
    for (const one of within) if (one.attributes.has("data-c")) around.add(one.attributes.get("data-c") as string);
  }
}

export function reportOnce(ctx: RenderContext, found: Diagnostic): void {
  const { diagnostics } = stateOf(ctx);
  if (!diagnostics.some((d) => d.code === found.code && d.file === found.file && d.start === found.start)) diagnostics.push(found);
}

export function createContext(site: SiteInfo, addresses: Addresses = new Map()): RenderContext {
  return new Frame(new PageContext(site, addresses));
}

const compare = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

function compareLinks(a: Link, b: Link): number {
  return compare(a.file, b.file) || a.start - b.start || compare(a.attribute, b.attribute) || compare(a.href, b.href);
}

export interface InlineTexts {
  scripts: readonly string[];
  styles: readonly string[];
}

export interface Finished {
  html: string;
  usage: Omit<Usage, "inline">;
  inline: InlineTexts;
  assets: ReadonlySet<string>;
  captureText: string;
  captured(): { component: string; json: string }[];
}

export function finish(ctx: RenderContext, html: string, idPrefix = "s"): Finished {
  const page = stateOf(ctx);
  const ids = new Map<number, number>();
  const heads = new Set<number>();
  const assets = new Set<string>();
  const tokens = tokensIn(html);
  for (const { kind, n } of tokens) {
    if (kind === "i" && n <= page.ids && !ids.has(n)) ids.set(n, ids.size + 1);
    if (kind === "h" && n <= page.heads.length) heads.add(n);
  }
  for (let n = 1; n <= page.ids; n += 1) if (!ids.has(n)) ids.set(n, ids.size + 1);
  const resolve = (text: string, found = tokensIn(text)): string => {
    let resolved = "";
    let at = 0;
    for (const { kind, n, asset, start, end } of found) {
      const address = page.addresses.get(asset);
      if (kind === "a" ? address === undefined : n > (kind === "i" ? page.ids : page.heads.length)) continue;
      if (kind === "a") assets.add(asset);
      resolved += text.slice(at, start) + (address ?? (kind === "i" ? `${idPrefix}${ids.get(n)}` : ""));
      at = end;
    }
    return resolved + text.slice(at);
  };
  const components = [...page.components].sort(([a], [b]) => compare(a, b));
  const head = mergeHead([...heads].flatMap((n) => page.heads[n - 1] ?? []));
  return {
    html: resolve(html, tokens),
    usage: {
      components: components.flatMap(([id, { loads }]) => [...loads].sort(compare).map((load) => ({ id, load, ...(page.inner.has(id) && { inner: [...(page.inner.get(id) ?? [])].sort(compare) }) }))),
      branches: page.branches,
      shared: page.shared,
      numbered: [...page.numbered].sort(([a], [b]) => compare(a, b)),
      made: [...page.around].some((id) => page.behaviours.has(id)) ? [...page.made].sort(compare) : [],
      nested: page.nested,
      stylesheets: [...page.stylesheets].sort(compare),
      head: resolve(head),
      reflected: [...page.reflected].sort(compare),
      links: [...page.links].sort(compareLinks),
      captures: [...page.captureBytes].sort(([a], [b]) => compare(a, b)).map(([component, bytes]) => ({ component, bytes })),
      diagnostics: [...page.diagnostics],
    },
    inline: { scripts: page.inline.scripts.map((text) => resolve(text)), styles: page.inline.styles.map((text) => resolve(text)) },
    assets,
    captureText: page.captures.sort(compare).join("\n"),
    captured: () =>
      page.instances
        .map(({ component, json, written }) => ({ component, json: resolve(json), at: html.indexOf(written) }))
        .sort((a, b) => a.at - b.at)
        .map(({ component, json }) => ({ component, json })),
  };
}
