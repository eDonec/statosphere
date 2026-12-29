import { inTemplate, nameIn, type RenderContext, stateOf, templateOf } from "./context.ts";
import { add, escapeAttribute, type Html, join, later, map, type Part } from "./html.ts";
import { checkCount, checkKeys, type ListPlace } from "./keys.ts";
import { scan } from "./scan.ts";
import type { Island } from "./serialize.ts";

export interface Row {
  key: unknown;
  html: Html;
}

export function $row(key: unknown, html: Html): Row {
  return { key, html };
}

function withAttribute({ html }: Html, attribute: string): Part {
  return map(html, (text) => {
    const end = scan(text).top[0]?.end ?? 0;
    return `${text.slice(0, end)} ${attribute}${text.slice(end)}`;
  });
}

function whenReady(rows: readonly (Row | Promise<Row>)[], write: (rows: readonly Row[]) => Part): Part {
  return rows.some((row) => row instanceof Promise) ? later(Promise.all(rows), write) : write(rows as readonly Row[]);
}

// The rows of a use whose list never changes, which no script has to find.
function plainRows(place: ListPlace, rows: readonly Row[]): Part {
  checkKeys(place, undefined, rows.map(({ key }) => key));
  return join(rows.map(({ html }) => html.html));
}

// The rows on show come first, in their order, then the rest in the order of the source. `shown` is null in a branch that is not shown.
export function $list<T>(
  ctx: RenderContext,
  file: string,
  start: number,
  end: number,
  data: Island | undefined,
  slot: number,
  source: readonly T[] | null | undefined,
  shown: readonly T[] | null | undefined,
  row: (item: T, index: number) => Row | Promise<Row>,
): Part {
  const place: ListPlace = { ctx, file, start, end };
  if (data === undefined) return whenReady((shown ?? []).map(row), (rows) => plainRows(place, rows));
  const items = source ?? [];
  checkCount(place, items.length);
  const places = new Map(items.map((item, index) => [item, index]));
  const first = shown === null ? [...items.keys()] : (shown ?? []).map((item) => places.get(item) as number);
  const order = [...new Set([...first, ...items.keys()])];
  const positions: number[] = [];
  for (const [position, index] of order.entries()) positions[index] = position;
  data.positions[slot] = positions;
  return whenReady(
    order.map((index, position) => row(items[index] as T, position)),
    (rows) => {
      checkKeys(place, order.map((index) => items[index]), rows.map(({ key }) => key));
      return join(rows.map(({ html }, index) => (index < first.length ? html.html : withAttribute(html, "hidden"))));
    },
  );
}

function writeTemplate({ ctx, file, start, end }: ListPlace, skeleton: readonly Html[], once: readonly string[], ids: boolean): Part {
  const part = join(skeleton.map(({ html }) => html));
  if (typeof part === "string") return part;
  const place = `${file}:${start}`;
  const fail = (what: string, fix: string): never => {
    throw new Error(`${file}: the list of \`<${nameIn(ctx)}>\` at ${start}-${end} ${what} ${fix}`);
  };
  const checked = map(part, (html) => {
    const { tags } = scan(html);
    if (tags.some(({ attributes }) => attributes.has("data-c"))) stateOf(ctx).branches = true;
    for (const marker of once) {
      const written = (...names: readonly string[]): number => tags.filter(({ attributes }) => names.some((name) => attributes.get(name) === marker)).length;
      const count = written("data-t") || written("data-r", "data-o");
      if (count !== 1) {
        fail(`gives a component an element that the row changes, and the component writes it ${count === 0 ? "nowhere" : `${count} times`}.`, "It has one place in the row: write `{children}`, or the prop that holds it, once.");
      }
    }
    return html;
  });
  return (at, out) => {
    const lists = templateOf(at)?.lists ?? [];
    if (lists.includes(place)) fail("has rows that hold the component itself, so its row template would have no end.", "Write the inner level as a list in the row, or give each level a component of its own.");
    add(checked, inTemplate(at, { lists: [...lists, place], ids }), out);
  };
}

export function $rows<T>(
  ctx: RenderContext,
  file: string,
  start: number,
  end: number,
  marker: string,
  items: readonly T[] | null | undefined,
  row: (item: T, index: number) => Row | Promise<Row>,
  skeleton: Html | readonly Html[] | undefined,
  once: readonly string[] = [],
  ids = false,
): Part {
  const place: ListPlace = { ctx, file, start, end };
  const made = (): (Row | Promise<Row>)[] => (items ?? []).map((item, index) => row(item, index));
  if (skeleton === undefined) return whenReady(made(), (rows) => plainRows(place, rows));
  const template = writeTemplate(place, [skeleton].flat(), once, ids);
  return whenReady(
    made(),
    (rows) => {
      checkKeys(place, undefined, rows.map(({ key }) => key));
      const written = rows.map(({ key, html }) => withAttribute(html, `data-k="${escapeAttribute(String(key))}"`));
      return join([...written, `<template data-t="${marker}">`, template, "</template>"]);
    },
  );
}
