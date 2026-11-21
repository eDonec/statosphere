import { Html } from "./html.ts";

export function raw(html: string): Html {
  return new Html(String(html));
}
