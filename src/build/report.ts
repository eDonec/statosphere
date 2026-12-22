import { gzipSync } from "node:zlib";

export interface PageReport {
  url: string;
  file: string;
  htmlBytes: number;
  scriptBytes: number;
  scriptGzipBytes: number;
  chunks: readonly string[];
  captures: readonly string[];
}

export interface Report {
  pages: readonly PageReport[];
}

export function textReport(report: Report): string {
  const width = Math.max(0, ...report.pages.map((page) => page.file.length));
  const htmlWidth = Math.max(0, ...report.pages.map((page) => String(page.htmlBytes).length));
  const scriptWidth = Math.max(0, ...report.pages.map((page) => String(page.scriptBytes).length));
  return report.pages
    .map(
      (page) =>
        `${page.file.padEnd(width)}  ${String(page.htmlBytes).padStart(htmlWidth)} B HTML  ${String(page.scriptBytes).padStart(scriptWidth)} B script`,
    )
    .join("\n");
}

export function jsonReport(report: Report): string {
  return JSON.stringify(
    {
      pages: report.pages.map((page) => ({
        url: page.url,
        file: page.file,
        htmlBytes: page.htmlBytes,
        scriptBytes: page.scriptBytes,
        scriptGzipBytes: page.scriptGzipBytes,
        chunks: page.chunks,
        captures: page.captures,
      })),
    },
    null,
    2,
  );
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
    scriptGzipBytes: gzipSync(bytes, { level: 9 }).byteLength,
    chunks: [...chunks, ...lazy].map((chunk) => chunk.path),
  };
}
