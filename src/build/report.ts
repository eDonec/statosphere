import type { Analysis } from "../compiler/analyse/index.ts";
import type { ComponentModel, Fields, Range } from "../compiler/analyse/model.ts";
import { type BudgetReport, gzipBytes } from "./budgets.ts";
import type { Usage } from "./protocol.ts";

export interface PageReport {
  url: string;
  file: string;
  htmlBytes: number;
  htmlGzipBytes: number;
  scriptBytes: number;
  scriptGzipBytes: number;
  chunks: readonly string[];
  captures: readonly CaptureReport[];
  captureGzipBytes: number;
}

interface CaptureReport {
  component: string;
  file: string;
  fields: readonly string[];
  bytes: number;
}

export interface Report {
  pages: readonly PageReport[];
  budgets: BudgetReport;
}

export function findComponent(models: ReadonlyMap<string, Analysis>, id: string): { analysis: Analysis; component: ComponentModel } | undefined {
  for (const analysis of models.values()) {
    const component = analysis.model.components.find((candidate) => candidate.live && candidate.id === id);
    if (component !== undefined) return { analysis, component };
  }
  return undefined;
}

export function fieldsOf(fields: Fields): string {
  return Object.entries(fields).map(([name, inner]) => (inner === true ? name : `${name} { ${fieldsOf(inner)} }`)).join(", ");
}

export function capturedFields({ analysis, component }: { analysis: Analysis; component: ComponentModel }): string[] {
  const textOf = ({ start, end }: Range): string => analysis.source.slice(start, end).replace(/\s*\n\s*/g, " ");
  const captures = [...component.captures].sort((a, b) => (a.element ?? -1) - (b.element ?? -1) || a.slot - b.slot);
  return [
    ...new Set([
      ...captures.map(({ expression, pick }) => (pick === undefined ? textOf(expression) : `${textOf(expression)} { ${fieldsOf(pick.fields)} }`)),
      ...component.projections.map(({ source }) => `the rows of ${textOf(source)}`),
    ]),
  ];
}

export function capturesOf(models: ReadonlyMap<string, Analysis>, captures: Usage["captures"]): CaptureReport[] {
  return captures.flatMap(({ component: id, bytes }) => {
    const found = bytes === 0 ? undefined : findComponent(models, id);
    return found === undefined ? [] : [{ component: found.component.name, file: found.analysis.model.file, fields: capturedFields(found), bytes }];
  });
}

export function textReport(report: Report): string {
  const width = Math.max(0, ...report.pages.map((page) => page.file.length));
  const htmlWidth = Math.max(0, ...report.pages.map((page) => String(page.htmlBytes).length));
  const scriptWidth = Math.max(0, ...report.pages.map((page) => String(page.scriptBytes).length));
  const pages = report.pages.flatMap((page) => [
    `${page.file.padEnd(width)}  ${String(page.htmlBytes).padStart(htmlWidth)} B HTML  ${String(page.scriptBytes).padStart(scriptWidth)} B script${page.scriptBytes === 0 ? "" : ` (${page.scriptGzipBytes} B gzip)`}`,
    ...(page.chunks.length === 0 ? [] : [`  chunks    ${page.chunks.join(", ")}`]),
    ...(page.captures.length === 0 ? [] : [`  captures  ${page.captures.map(({ component, fields, bytes }) => `${component} ${bytes} B: ${fields.join(", ")}`).join("; ")}`]),
  ]);
  const budgets = Object.entries(report.budgets).map(([name, { largest, limit, at }]) => `${name} ${largest} of ${limit} B${at === null ? "" : ` (${at})`}`);
  return [...pages, `budgets, largest with gzip: ${budgets.join(", ")}`].join("\n");
}

export function jsonReport(report: Report): string {
  return JSON.stringify(report, null, 2);
}

export function pageScript(
  entry: string | undefined,
  chunks: readonly { path: string; contents: Uint8Array }[],
  lazy: readonly { path: string }[] = [],
): Pick<PageReport, "scriptBytes" | "scriptGzipBytes" | "chunks"> {
  if (entry === undefined) return { scriptBytes: 0, scriptGzipBytes: 0, chunks: [] };
  const bytes = Buffer.concat([Buffer.from(entry), ...chunks.map((chunk) => chunk.contents)]);
  return {
    scriptBytes: bytes.byteLength,
    scriptGzipBytes: gzipBytes(bytes),
    chunks: [...chunks, ...lazy].map((chunk) => chunk.path),
  };
}
