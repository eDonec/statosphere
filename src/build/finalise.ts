import type { Diagnostic } from "../compiler/diagnostics/index.ts";
import ss2004, { type MissingPart } from "../compiler/diagnostics/ss2004.ts";
import type { CspDirectives } from "../config/define.ts";
import { escapeAttribute } from "../render/html.ts";
import { scan, type Tag } from "../render/scan.ts";
import { headToken } from "../render/tokens.ts";
import { pagePolicy } from "./csp.ts";
import type { Usage } from "./protocol.ts";
import { reflectScript } from "./reflect.ts";

export interface FinaliseOptions {
  stylesheets: readonly string[];
  layout: string | undefined;
  file: string;
  expectedLayout: string;
  preloads: readonly string[];
  entry: Entry | undefined;
  csp?: CspDirectives | false;
  speculation?: string;
  document?: string;
}

export type Entry = string | { src: string; waits?: boolean } | { classic: string };

export type FinaliseResult = { ok: true; html: string; wait: string; policy?: string } | { ok: false; diagnostic: Diagnostic };

export const doctype = "<!doctype html>";

function missingPart(html: string, at: number): Exclude<MissingPart, "layout"> | undefined {
  if (!/^<html[\s/>]/.test(html)) return "html";
  if (at === -1) return "head";
  const body = html.indexOf("<body", at + headToken.length);
  if (body === -1) return "body";
  const around = html.slice(0, html.indexOf("<head")) + html.slice(html.indexOf("</head>", at), body);
  return around.includes("<template") ? "outside" : undefined;
}

const inlineOf = (entry: Entry | undefined): string => (typeof entry === "string" ? entry : entry !== undefined && "classic" in entry ? entry.classic : "");

const ownRemoval = "document.currentScript.remove()";

// WebKit holds a module script back for no stylesheet, but a classic one, as the other browsers do for both.
// A classic entry waits for the stylesheets above it, and starts once the parser has ended: only a link below it needs this.
function stylesFirst({ entry, stylesheets }: FinaliseOptions, head: string, html: string): string {
  if (typeof entry === "object" && "classic" in entry) return linksStylesheet(html) ? ownRemoval : "";
  const waits = typeof entry === "string" || (entry !== undefined && "src" in entry && entry.waits === true);
  return waits && (stylesheets.length > 0 || linksStylesheet(head + html)) ? ownRemoval : "";
}

const linkForm = /<link(?=[\s/])(?:"[^"]*"|'[^']*'|[^>"'])*>/gi;

function isStylesheetLink({ name, attributes, inert, within }: Tag): boolean {
  const rel = (attributes.get("rel") ?? "").toLowerCase().split(/\s+/);
  return name === "link" && rel.includes("stylesheet") && !rel.includes("alternate") && !inert && within.every((outer) => outer.name !== "noscript");
}

function linksStylesheet(html: string): boolean {
  if (!(html.match(linkForm) ?? []).some((link) => /stylesheet/i.test(link))) return false;
  return scan(html, isStylesheetLink).tags.some(isStylesheetLink);
}

function atEndOfBody(html: string, text: string): string {
  const end = html.search(/<\/body\s*>\s*(?:<\/html\s*>\s*)?$/i);
  if (end === -1) return html + text;
  return html.slice(0, end) + text + html.slice(end);
}

function entryScript(entry: Entry): string {
  if (typeof entry === "string") return `<script type="module">${entry}</script>`;
  if ("classic" in entry) return `<script>${entry.classic}</script>`;
  return `<script type="module" src="${escapeAttribute(entry.src)}"></script>`;
}

export const policyTag = (policy: string): string => `<meta http-equiv="Content-Security-Policy" content="${escapeAttribute(policy)}">`;

// `base` is a path prefix, and a pattern reads the characters below as its own.
const speculationRules = (base: string): string =>
  JSON.stringify({ prefetch: [{ where: { href_matches: `${base.replace(/[\\*+?:(){}]/g, "\\$&")}*` }, eagerness: "moderate" }] }).replaceAll("<", "\\u003c");

export function finalisePage(html: string, usage: Usage, options: FinaliseOptions): FinaliseResult {
  const at = html.indexOf(`>${headToken}`) + 1 || -1;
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
        message: ss2004.message(file, missing, options.expectedLayout, options.document),
        fix: ss2004.fix(file, missing, options.expectedLayout, options.document),
      },
    };
  }
  const reflect = reflectScript(usage.reflected);
  const rules = options.speculation === undefined ? "" : speculationRules(options.speculation);
  const wait = stylesFirst(options, usage.head, html);
  const policy = pagePolicy(options.csp ?? false, usage.inline, [reflect, inlineOf(options.entry), rules, wait].filter((text) => text !== ""));
  const links = [
    ...options.stylesheets.map((href) => `<link rel="stylesheet" href="${escapeAttribute(href)}">`),
    ...options.preloads.map((href) => `<link rel="modulepreload" href="${escapeAttribute(href)}">`),
    ...(options.entry === undefined ? [] : [entryScript(options.entry)]),
    ...(rules === "" ? [] : [`<script type="speculationrules">${rules}</script>`]),
  ];
  const head = [policy === undefined ? "" : policyTag(policy.meta), usage.head, reflect === "" ? "" : `<script>${reflect}</script>`, ...links];
  const rest = html.slice(at + headToken.length).replaceAll(`>${headToken}`, ">");
  return { ok: true, html: doctype + html.slice(0, at) + head.join("") + (wait === "" ? rest : atEndOfBody(rest, `<script>${wait}</script>`)), wait, ...(policy === undefined ? {} : { policy: policy.header }) };
}
