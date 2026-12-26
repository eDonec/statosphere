import { Html } from "./html.ts";
import { withoutHeads } from "./tokens.ts";

export function raw(html: string): Html {
  return new Html(withoutHeads(String(html)).replace(/\uE000(h(?:e?a?d?|[1-9][0-9]*))?$/, "&#xE000;$1"));
}
