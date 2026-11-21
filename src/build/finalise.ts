import type { Diagnostic } from "../compiler/diagnostics/index.ts";
import { headToken } from "../compiler/emit-server/head.ts";
import { escapeAttribute } from "../render/html.ts";
import type { Usage } from "./protocol.ts";

export interface FinaliseOptions {
  stylesheets: readonly string[];
}

export type FinaliseResult = { ok: true; html: string } | { ok: false; diagnostic: Diagnostic };

export function finalisePage(html: string, usage: Usage, options: FinaliseOptions): FinaliseResult {
  const at = html.indexOf(headToken);
  if (at === -1) return { ok: true, html };
  const links = options.stylesheets.map((href) => `<link rel="stylesheet" href="${escapeAttribute(href)}">`);
  const injected = usage.head + links.join("");
  return { ok: true, html: html.slice(0, at) + injected + html.slice(at + headToken.length) };
}
