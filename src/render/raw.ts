import { Html } from "./html.ts";
import { withoutHeads } from "./tokens.ts";

export function raw(html: string): Html {
  return new Html(withoutHeads(String(html)));
}
