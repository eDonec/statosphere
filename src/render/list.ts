import type { RenderContext } from "./context.ts";
import { escapeAttribute, type Html, join, later, map, type Part } from "./html.ts";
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

// The rows on show come first, in their order, then the rest in the order of the source. `shown` is null in a branch that is not shown.
export function $list<T>(
  ctx: RenderContext,
  file: string,
  start: number,
  end: number,
  data: Island,
  slot: number,
  source: readonly T[] | null | undefined,
  shown: readonly T[] | null | undefined,
  row: (item: T, index: number) => Row | Promise<Row>,
): Part {
  const items = source ?? [];
  const place: ListPlace = { ctx, file, start, end };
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

export function $rows<T>(
  ctx: RenderContext,
  file: string,
  start: number,
  end: number,
  marker: string,
  items: readonly T[] | null | undefined,
  row: (item: T, index: number) => Row | Promise<Row>,
  skeleton: Html,
): Part {
  return whenReady(
    (items ?? []).map((item, index) => row(item, index)),
    (rows) => {
      checkKeys({ ctx, file, start, end }, undefined, rows.map(({ key }) => key));
      const written = rows.map(({ key, html }) => withAttribute(html, `data-k="${escapeAttribute(String(key))}"`));
      return join([...written, `<template data-t="${marker}">`, skeleton.html, "</template>"]);
    },
  );
}
