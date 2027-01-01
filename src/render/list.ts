import { $marks, inTemplate, nameIn, noteMade, type RenderContext, type Seen, stateOf, templateOf } from "./context.ts";
import { guarded, hiddenError, isRowless } from "./hidden.ts";
import { add, escapeAttribute, type Html, join, later, map, type Output, type Part, write } from "./html.ts";
import { checkCount, checkKeys, type ListPlace } from "./keys.ts";
import { type Scan, scan } from "./scan.ts";
import { rowId } from "./tokens.ts";
import type { Island } from "./serialize.ts";
import { Refusal } from "./refusal.ts";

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

// An element of the row that a component is given: its marker, its position and the props it goes through, on two lines, and whether an element that is given has children in its place.
type Given = readonly [marker: string, where: string, outdone?: boolean];

function writeTemplate({ ctx, file, start }: ListPlace, skeleton: readonly Html[], once: readonly Given[], ids: boolean, position: string, marker: string): { part: Part; isLeftOut: () => boolean } {
  const place = `${file}:${start}`;
  let isLeftOut = false;
  const unmade = (error: unknown): string => {
    if (isRowless(error)) {
      isLeftOut = true;
      return "";
    }
    throw hiddenError(error, position === "" ? file : `${file}:${position}`, "A row without an item", true);
  };
  const part = guarded(() => join(skeleton.map(({ html }) => html)), unmade);
  const fail = (what: string, fix: string): never => {
    throw new Refusal(`${file}:${position}: The list of \`<${nameIn(ctx)}>\` ${what} ${fix}`);
  };
  const checkRow = ({ top, loose }: Scan): void => {
    if (position !== "" && skeleton.length === 1 && (top.length !== 1 || loose)) {
      fail(`has rows that are ${loose ? "text" : top.length === 0 ? "nothing" : `${top.length} elements`}, given by the component that is the row.`, "The browser shows and moves a row as one element: write that element in the callback, `<li key={item.id}>…</li>`, and the component inside it.");
    }
  };
  if (typeof part === "string") {
    if (!isLeftOut) checkRow(scan(part));
    return { part, isLeftOut: () => isLeftOut };
  }
  const checked = map(part, (html) => {
    if (isLeftOut) return html;
    const found = scan(html);
    checkRow(found);
    const { tags } = found;
    if (ids) stateOf(ctx).numbered.set(marker, stateOf(ctx).numbered.get(marker) === true || html.includes(rowId));
    noteMade(ctx, tags);
    if (tags.some(({ attributes }) => attributes.has("data-c"))) stateOf(ctx).branches = true;
    for (const [marker, where, outdone] of once) {
      const written = (...names: readonly string[]): number => tags.filter(({ attributes }) => names.some((name) => attributes.get(name) === marker)).length;
      const count = written("data-t") || written("data-r", "data-o");
      if (count !== 1 && !(count === 0 && outdone === true)) {
        const [at, takers] = where.split("\n");
        throw new Refusal(`${file}:${at}: The list of \`<${nameIn(ctx)}>\` changes this part of its row. It is in ${takers}, which writes it ${count === 0 ? "nowhere" : `${count} times`}. It has one place in the row: write \`{children}\`, or the prop that holds it, once.`);
      }
    }
    return html;
  });
  const written = (at: RenderContext, out: Output): void => {
    const lists = templateOf(at)?.lists ?? [];
    if (lists.includes(place)) throw new Refusal(`${file}:${position}: The rows of this list hold \`<${nameIn(ctx)}>\` itself, so its row template would have no end. Write the inner level as a list in the row, or give each level a component of its own.`);
    add(checked, inTemplate(at, { lists: [...lists, place], ids, seen: templateOf(at)?.seen }), out);
  };
  return { part: written, isLeftOut: () => isLeftOut };
}

export function $rows<T>(
  ctx: RenderContext,
  file: string,
  start: number,
  end: number,
  marker: string,
  source: readonly T[] | null | undefined | (() => readonly T[] | null | undefined),
  row: (item: T, index: number) => Row | Promise<Row>,
  skeleton: Html | readonly Html[] | undefined,
  once: readonly Given[] = [],
  ids = false,
  position = "",
): Part {
  const place: ListPlace = { ctx, file, start, end };
  const isHidden = typeof source === "function";
  const made = (): (Row | Promise<Row>)[] => ((typeof source === "function" ? source() : source) ?? []).map((item, index) => row(item, index));
  if (skeleton === undefined) return whenReady(made(), (rows) => plainRows(place, rows));
  const { part, isLeftOut } = writeTemplate(place, [skeleton].flat(), once, ids, position, marker);
  const template = $marks(ctx, join([`<template data-t="${marker}">`, part, "</template>"]));
  const written = (): Part => whenReady(made(), (rows) => {
    checkKeys(place, undefined, rows.map(({ key }) => key));
    return join(rows.map(({ key, html }) => withAttribute(html, `data-k="${escapeAttribute(String(key))}"`)));
  });
  if (!isHidden) return join([written(), template]);
  return (at, out) => {
    const [blank, real]: Seen[] = [new Map(), new Map()];
    const noting = (seen: Seen): RenderContext => inTemplate(at, { lists: [], ids: true, ...templateOf(at), seen });
    const all = (html: string): string | Promise<string> => {
      if (isLeftOut()) return write(join([written(), html]), at);
      if (blank.size === 0) return html;
      const rows = write(written(), noting(real));
      const chosen = (text: string): string | Promise<string> => ([...blank].some(([form, [given]]) => real.get(form)?.some((one) => one !== given) === true) ? write(join([text, $marks(ctx, `<template data-t="${marker}"></template>`)]), at) : html);
      return typeof rows === "string" ? chosen(rows) : rows.then(chosen);
    };
    const text = write(template, noting(blank));
    add(typeof text === "string" ? all(text) : text.then(all), at, out);
  };
}
