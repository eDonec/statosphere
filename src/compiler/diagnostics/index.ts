import ss1010 from "./ss1010.ts";
import ss1011 from "./ss1011.ts";
import ss2001 from "./ss2001.ts";
import ss2002 from "./ss2002.ts";
import ss2003 from "./ss2003.ts";
import ss2004 from "./ss2004.ts";
import ss2005 from "./ss2005.ts";
import ss2006 from "./ss2006.ts";
import ss2010 from "./ss2010.ts";

export type DiagnosticCode = `SS${number}`;

export interface Diagnostic {
  code: DiagnosticCode;
  severity: "error" | "warning";
  file: string;
  start: number;
  end: number;
  message: string;
  fix?: string;
}

export interface DiagnosticDefinition<Args extends readonly unknown[] = readonly unknown[]> {
  code: DiagnosticCode;
  severity: "error" | "warning";
  message(...args: Args): string;
  fix?(...args: Args): string;
}

const all: readonly DiagnosticDefinition[] = [ss1010, ss1011, ss2001, ss2002, ss2003, ss2004, ss2005, ss2006, ss2010];

export const definitions: ReadonlyMap<DiagnosticCode, DiagnosticDefinition> = new Map(
  all.map((definition) => [definition.code, definition]),
);

export function docsLink(code: DiagnosticCode): string {
  return `https://statosphere.dev/diagnostics#${code.toLowerCase()}`;
}

function lineAt(source: string, offset: number): { number: number; start: number; end: number } {
  let number = 1;
  let start = 0;
  for (let i = source.indexOf("\n"); i !== -1 && i < offset; i = source.indexOf("\n", i + 1)) {
    number += 1;
    start = i + 1;
  }
  const newline = source.indexOf("\n", start);
  let end = newline === -1 ? source.length : newline;
  if (source[end - 1] === "\r") end -= 1;
  return { number, start, end };
}

export function location(sourceText: string, file: string, offset: number): string {
  const line = lineAt(sourceText, offset);
  return `${file}:${line.number}:${offset - line.start + 1}`;
}

const indent = (text: string): string =>
  text
    .split("\n")
    .map((line) => `  ${line}`)
    .join("\n");

export function format(diagnostic: Diagnostic, sourceText: string): string {
  const start = Math.min(Math.max(diagnostic.start, 0), sourceText.length);
  const line = lineAt(sourceText, start);
  const column = start - line.start + 1;
  const text = sourceText.slice(line.start, line.end);
  const gutter = String(line.number);
  const lead = text.slice(0, column - 1).replace(/[^\t]/g, " ");
  const width = Math.max(1, Math.min(diagnostic.end, line.end) - start);
  const out = [
    `${diagnostic.code}  ${diagnostic.file}:${line.number}:${column}`,
    "",
    `  ${gutter} | ${text}`,
    `  ${" ".repeat(gutter.length)} | ${lead}${"^".repeat(width)}`,
    indent(diagnostic.message),
    "",
  ];
  if (diagnostic.fix !== undefined) out.push(`  Fix:  ${diagnostic.fix.replaceAll("\n", "\n        ")}`, "");
  out.push(`  Docs: ${docsLink(diagnostic.code)}`, "");
  return out.join("\n");
}
