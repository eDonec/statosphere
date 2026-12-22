import { decodeReferences } from "../compiler/html-tables.ts";
import { escapeText, join, type Part } from "./html.ts";
import { scan } from "./scan.ts";

const isNothing = (value: unknown): boolean => value === undefined || value === null || value === false;

function optionValue(html: string, start: number, attributes: ReadonlyMap<string, string>): string {
  const written = attributes.get("value");
  if (written !== undefined) return decodeReferences(written);
  const text = /^>([\s\S]*?)(?:<\/?(?:option|optgroup|select)\b|$)/i.exec(html.slice(start))?.[1] ?? "";
  return decodeReferences(text.replace(/<[^>]*>/g, "")).replace(/[ \t\n\f\r]+/g, " ").replace(/^ | $/g, "");
}

function choose(value: unknown, html: string): string {
  const chosen = scan(html).tags.find(({ name, inert, end, attributes }) => name === "option" && !inert && optionValue(html, end, attributes) === String(value));
  if (chosen === undefined || chosen.attributes.has("selected")) return html;
  return `${html.slice(0, chosen.end)} selected${html.slice(chosen.end)}`;
}

export function $select(value: unknown, ...children: readonly Part[]): Part {
  const html = join(children);
  if (isNothing(value)) return html;
  return typeof html === "string" ? choose(value, html) : html.then((done) => choose(value, done));
}

// The parser drops one newline after the opening tag.
export function $textarea(value: unknown): string {
  const text = isNothing(value) ? "" : String(value);
  return `${/^[\r\n]/.test(text) ? "\n" : ""}${escapeText(text)}`;
}
