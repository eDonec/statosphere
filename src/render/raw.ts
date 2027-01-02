import { Html } from "./html.ts";
import { withoutHeads } from "./tokens.ts";

/**
 * Writes HTML as it is, without escaping, at build time only. Give it only HTML that you trust, such as rendered Markdown.
 *
 * More: `npx statosphere guide data`.
 *
 * @example
 * ```tsx
 * <article>{raw(html)}</article>
 * ```
 */
export function raw(html: string): Html {
  return new Html(withoutHeads(String(html)).replace(/\uE000(h(?:[1-9][0-9]*)?)?$/, "&#xE000;$1"));
}
