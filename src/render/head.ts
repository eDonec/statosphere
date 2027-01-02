import { type HeadEntry, type RenderContext, stateOf, token } from "./context.ts";
import { collect, type Html, type Part } from "./html.ts";
import { Refusal } from "./refusal.ts";

/**
 * Puts its children into the `<head>` of the page, from any component.
 *
 * A later `<title>`, `<meta>` of the same name or canonical link replaces an earlier one. It cannot follow state: set `document.title` in an effect.
 *
 * More: `npx statosphere guide pages`.
 *
 * @example
 * ```tsx
 * <Head>
 *   <title>{film.title}</title>
 * </Head>
 * ```
 */
export function Head(_props: { children?: unknown }): never {
  throw new Refusal("<Head> is compiled away; it cannot be called as a function.");
}

export function $head(ctx: RenderContext, entries: readonly (readonly [key: string | null, html: Html])[]): Part {
  const page = stateOf(ctx);
  const slot = page.heads.push([]) - 1;
  const issued = token("h", slot + 1);
  return collect(
    entries.map(([, { html }]) => html),
    (texts) => {
      page.heads[slot] = entries.map(([key], index) => ({ key, html: texts[index] as string }));
      return issued;
    },
  );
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
