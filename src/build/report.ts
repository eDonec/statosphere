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
