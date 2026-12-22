import type { RenderContext } from "./context.ts";
import type { Html, Part } from "./html.ts";
import { checkCount, checkKeys, type ListPlace } from "./keys.ts";
import { scan } from "./scan.ts";
import type { Island } from "./serialize.ts";

export interface Row {
  key: unknown;
  html: Html;
}

export function $row(key: unknown, html: Html | Promise<Html>): Row | Promise<Row> {
  return html instanceof Promise ? html.then((done) => ({ key, html: done })) : { key, html };
}

function hide(html: string): string {
  const end = scan(html).top[0]?.end ?? 0;
  return `${html.slice(0, end)} hidden${html.slice(end)}`;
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
  const visible = new Set(first);
  const order = [...first, ...[...items.keys()].filter((index) => !visible.has(index))];
  const positions: number[] = [];
  for (const [position, index] of order.entries()) positions[index] = position;
  data.positions[slot] = positions;
  const write = (rows: readonly Row[]): string => {
    checkKeys(place, order.map((index) => items[index]), rows.map(({ key }) => key));
    return rows.map(({ html }, index) => (index < first.length ? html.html : hide(html.html))).join("");
  };
  const rows = order.map((index, position) => row(items[index] as T, position));
  return rows.some((found) => found instanceof Promise) ? Promise.all(rows).then(write) : write(rows as Row[]);
}
