import type { Diagnostic } from "../compiler/diagnostics/index.ts";
import ss2004, { type MissingPart } from "../compiler/diagnostics/ss2004.ts";
import { headToken } from "../compiler/emit-server/head.ts";
import { escapeAttribute } from "../render/html.ts";
import type { Usage } from "./protocol.ts";
import { reflectScript } from "./reflect.ts";

export interface FinaliseOptions {
  stylesheets: readonly string[];
  layout: string | undefined;
  file: string;
  expectedLayout: string;
  preloads: readonly string[];
  entry: string | { src: string } | undefined;
}

export type FinaliseResult = { ok: true; html: string } | { ok: false; diagnostic: Diagnostic };

export const doctype = "<!doctype html>";

function missingPart(html: string, at: number): Exclude<MissingPart, "layout"> | undefined {
  if (!/^<html[\s/>]/.test(html)) return "html";
  if (at === -1) return "head";
  if (!html.includes("<body", at + headToken.length)) return "body";
  return undefined;
}

function entryScript(entry: string | { src: string }): string {
  if (typeof entry === "string") return `<script type="module">${entry}</script>`;
  return `<script type="module" src="${escapeAttribute(entry.src)}"></script>`;
}

export function finalisePage(html: string, usage: Usage, options: FinaliseOptions): FinaliseResult {
  const at = html.indexOf(headToken);
  const missing = options.layout === undefined ? "layout" : missingPart(html, at);
  if (missing !== undefined) {
    const file = options.layout ?? options.file;
    return {
      ok: false,
      diagnostic: {
        code: ss2004.code,
        severity: ss2004.severity,
        file,
        start: 0,
        end: 0,
        message: ss2004.message(file, missing, options.expectedLayout),
        fix: ss2004.fix(file, missing, options.expectedLayout),
      },
    };
  }
  const links = [
    ...options.stylesheets.map((href) => `<link rel="stylesheet" href="${escapeAttribute(href)}">`),
    ...options.preloads.map((href) => `<link rel="modulepreload" href="${escapeAttribute(href)}">`),
    ...(options.entry === undefined ? [] : [entryScript(options.entry)]),
  ];
  return { ok: true, html: doctype + html.slice(0, at) + usage.head + reflectScript(usage.reflected) + links.join("") + html.slice(at + headToken.length) };
}
