import { type HeadEntry, type RenderContext, stateOf, token } from "./context.ts";
import type { Html } from "./html.ts";

export function Head(_props: { children?: unknown }): never {
  throw new Error("<Head> is compiled away; it cannot be called as a function.");
}

export function $head(
  ctx: RenderContext,
  entries: readonly (readonly [key: string | null, html: Html | Promise<Html>])[],
): string | Promise<string> {
  const page = stateOf(ctx);
  const slot = page.heads.push([]) - 1;
  const issued = token("h", slot + 1);
  const store = (done: readonly Html[]): string => {
    page.heads[slot] = entries.map(([key], index) => ({ key, html: (done[index] as Html).html }));
    return issued;
  };
  const values = entries.map(([, html]) => html);
  if (values.some((value) => value instanceof Promise)) return Promise.all(values).then(store);
  return store(values as readonly Html[]);
}

export function mergeHead(entries: readonly HeadEntry[]): string {
  const slots: string[] = [];
  const at = new Map<string, number>();
  for (const { key, html } of entries) {
    const index = key === null ? undefined : at.get(key);
    if (index !== undefined) {
      slots[index] = html;
    } else {
      if (key !== null) at.set(key, slots.length);
      slots.push(html);
    }
  }
  return slots.join("");
}
