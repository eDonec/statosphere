import type { Link, SiteInfo, Usage } from "../build/protocol.ts";
import type { Diagnostic } from "../compiler/diagnostics/index.ts";
import { mergeHead } from "./head.ts";

export interface RenderContext {
  id(): string;
  used(file: string): void;
  readonly site: SiteInfo;
}

export interface HeadEntry {
  key: string | null;
  html: string;
}

interface Names {
  readonly name: string;
  readonly above: Names | undefined;
}

// The place where HTML is written: the components around it, over the state the whole page shares.
class Frame implements RenderContext {
  readonly page: PageContext;
  readonly names: Names | undefined;
  readonly load: string | undefined;

  constructor(page: PageContext, names?: Names, load?: string) {
    this.page = page;
    this.names = names;
    this.load = load;
  }

  get site(): SiteInfo {
    return this.page.site;
  }

  id(): string {
    return this.page.id();
  }

  used(file: string): void {
    this.page.used(file);
  }
}

class PageContext {
  readonly site: SiteInfo;
  ids = 0;
  readonly heads: (readonly HeadEntry[])[] = [];
  readonly stylesheets = new Set<string>();
  readonly links: Link[] = [];
  readonly diagnostics: Diagnostic[] = [];
  readonly components = new Map<string, { loads: Set<string>; bytes: number }>();

  constructor(site: SiteInfo) {
    this.site = site;
  }

  id(): string {
    this.ids += 1;
    return token("i", this.ids);
  }

  used(file: string): void {
    this.stylesheets.add(file);
  }

  root(id: string, load: string | undefined): void {
    const component = this.components.get(id) ?? { loads: new Set(), bytes: 0 };
    component.loads.add(load?.replace(/:.*/s, "") ?? "eager");
    this.components.set(id, component);
  }

  captured(id: string, bytes: number): void {
    const component = this.components.get(id);
    if (component !== undefined) component.bytes += bytes;
  }
}

export function token(kind: "i" | "h", n: number): string {
  return `${kind}${n}`;
}

const tokens = /([ih])([1-9][0-9]*)/g;

function frameOf(ctx: RenderContext): Frame {
  if (!(ctx instanceof Frame)) throw new Error("A render context must come from createContext.");
  return ctx;
}

export function stateOf(ctx: RenderContext): PageContext {
  return frameOf(ctx).page;
}

export function enter(ctx: RenderContext, name: string, load: string | undefined): RenderContext {
  const { page, names } = frameOf(ctx);
  return new Frame(page, { name, above: names }, load);
}

export function reportOnce(ctx: RenderContext, found: Diagnostic): void {
  const { diagnostics } = stateOf(ctx);
  if (!diagnostics.some((d) => d.code === found.code && d.file === found.file && d.start === found.start)) diagnostics.push(found);
}

export function createContext(site: SiteInfo): RenderContext {
  return new Frame(new PageContext(site));
}

const compare = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

function compareLinks(a: Link, b: Link): number {
  return compare(a.file, b.file) || a.start - b.start || compare(a.attribute, b.attribute) || compare(a.href, b.href);
}

export function finish(ctx: RenderContext, html: string): { html: string; usage: Usage } {
  const page = stateOf(ctx);
  const ids = new Map<number, number>();
  const heads = new Set<number>();
  for (const [, kind, digits] of html.matchAll(tokens)) {
    const n = Number(digits);
    if (kind === "i" && n <= page.ids && !ids.has(n)) ids.set(n, ids.size + 1);
    if (kind === "h" && n <= page.heads.length) heads.add(n);
  }
  for (let n = 1; n <= page.ids; n += 1) if (!ids.has(n)) ids.set(n, ids.size + 1);
  const resolve = (text: string): string =>
    text.replace(tokens, (whole, kind: string, digits: string) => {
      const n = Number(digits);
      if (kind === "i") return n <= page.ids ? `s${ids.get(n)}` : whole;
      return n <= page.heads.length ? "" : whole;
    });
  const components = [...page.components].sort(([a], [b]) => compare(a, b));
  const head = mergeHead([...heads].flatMap((n) => page.heads[n - 1] ?? []));
  return {
    html: resolve(html),
    usage: {
      components: components.flatMap(([id, { loads }]) => [...loads].sort(compare).map((load) => ({ id, load }))),
      stylesheets: [...page.stylesheets].sort(compare),
      head: resolve(head),
      links: [...page.links].sort(compareLinks),
      captures: components.map(([component, { bytes }]) => ({ component, fields: [], bytes })),
      diagnostics: [...page.diagnostics],
    },
  };
}
