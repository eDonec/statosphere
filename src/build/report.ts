import type { Analysis } from "../compiler/analyse/index.ts";
import type { Capture, ComponentModel, Fields, Range } from "../compiler/analyse/model.ts";
import { componentKey, type LiveComponent } from "../compiler/plugin.ts";
import { type BudgetReport, gzipBytes, type Measured } from "./budgets.ts";
import { byCodeUnit } from "../router/routes.ts";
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

export interface ComponentReport {
  component: string;
  file: string;
  chunk: string;
  bytes: number;
  gzipBytes: number;
}

export interface Report {
  pages: readonly PageReport[];
  components?: readonly ComponentReport[];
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

const textOf = (source: string, { start, end }: Range): string => source.slice(start, end).replace(/\s*\n\s*/g, " ");

// A context that follows state has no expression: the build writes the fields that are read, where the provider follows nothing.
export function captureText(source: string, { channels }: ComponentModel, { slot, scope, expression }: Capture): string {
  const channel = scope === "instance" ? channels.find(({ capture }) => capture === slot) : undefined;
  return channel === undefined ? textOf(source, expression) : `${channel.name} { ${channel.fields.map(({ name }) => name).join(", ")} }`;
}

export function capturedFields({ analysis, component }: { analysis: Analysis; component: ComponentModel }): string[] {
  const { source } = analysis;
  const captures = [...component.captures].sort((a, b) => (a.element ?? -1) - (b.element ?? -1) || a.slot - b.slot);
  return [
    ...new Set([
      ...captures.map((capture) => `${captureText(source, component, capture)}${capture.pick === undefined ? "" : ` { ${fieldsOf(capture.pick.fields)} }`}`),
      ...component.projections.map((projection) => `the rows of ${textOf(source, projection.source)}`),
    ]),
  ];
}

export function capturesOf(models: ReadonlyMap<string, Analysis>, captures: Usage["captures"]): CaptureReport[] {
  return captures.flatMap(({ component: id, bytes }) => {
    const found = bytes === 0 ? undefined : findComponent(models, id);
    return found === undefined ? [] : [{ component: found.component.name, file: found.analysis.model.file, fields: capturedFields(found), bytes }];
  });
}

type Chunk = { path: string; contents: string | Uint8Array } | undefined;

export function measuredComponents(components: readonly LiveComponent[], models: ReadonlyMap<string, Analysis>, chunkOf: (id: string) => Chunk): Measured[] {
  return components.map((component) => {
    const { id, name, file } = component;
    const root = models.get(file)?.model.components.find((one) => one.id === id)?.fn;
    const chunk = chunkOf(componentKey(component));
    return { budget: "component", at: name, file, bytes: chunk === undefined ? 0 : gzipBytes(chunk.contents), ...(root === undefined ? {} : root) };
  });
}

export function componentReport(components: readonly LiveComponent[], chunkOf: (id: string) => Chunk): ComponentReport[] {
  return components
    .flatMap(({ id, name: component, file }) => {
      const chunk = chunkOf(id);
      return chunk === undefined ? [] : [{ component, file, chunk: chunk.path, bytes: Buffer.byteLength(chunk.contents), gzipBytes: gzipBytes(chunk.contents) }];
    })
    .sort((a, b) => byCodeUnit(a.file, b.file) || byCodeUnit(a.component, b.component));
}

function componentLines(components: readonly ComponentReport[]): string[] {
  const widthOf = (text: (entry: ComponentReport) => string): number => Math.max(0, ...components.map((entry) => text(entry).length));
  const [names, chunks, sizes] = [widthOf(({ component }) => component), widthOf(({ chunk }) => chunk), widthOf(({ bytes }) => String(bytes))];
  return components.map(({ component, chunk, bytes, gzipBytes }) => `${component.padEnd(names)}  ${chunk.padEnd(chunks)}  ${String(bytes).padStart(sizes)} B (${gzipBytes} B gzip)`);
}

const budgetsOf = ({ components, budgets }: Report): Partial<BudgetReport> => (components === undefined ? budgets : { component: budgets.component });

export function textReport(report: Report): string {
  const width = Math.max(0, ...report.pages.map((page) => page.file.length));
  const htmlWidth = Math.max(0, ...report.pages.map((page) => String(page.htmlBytes).length));
  const scriptWidth = Math.max(0, ...report.pages.map((page) => String(page.scriptBytes).length));
  const pages = report.pages.flatMap((page) => [
    `${page.file.padEnd(width)}  ${String(page.htmlBytes).padStart(htmlWidth)} B HTML  ${String(page.scriptBytes).padStart(scriptWidth)} B script${page.scriptBytes === 0 ? "" : ` (${page.scriptGzipBytes} B gzip)`}`,
    ...(page.chunks.length === 0 ? [] : [`  chunks    ${page.chunks.join(", ")}`]),
    ...(page.captures.length === 0 ? [] : [`  captures  ${page.captures.map(({ component, fields, bytes }) => `${component} ${bytes} B: ${fields.join(", ")}`).join("; ")}`]),
  ]);
  const budgets = Object.entries(budgetsOf(report)).map(([name, { largest, limit, at }]) => `${name} ${largest} of ${limit} B${at === null ? "" : ` (${at})`}`);
  return [...pages, ...componentLines(report.components ?? []), `budgets, largest with gzip: ${budgets.join(", ")}`].join("\n");
}

export function jsonReport(report: Report): string {
  return JSON.stringify({ ...report, budgets: budgetsOf(report) }, null, 2);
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
