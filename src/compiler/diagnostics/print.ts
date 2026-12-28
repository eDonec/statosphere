import type { Diagnostic, DiagnosticCode } from "./index.ts";

export function docsLink(code: DiagnosticCode): string {
  return `https://statosphere.dev/diagnostics/${code.toLowerCase()}`;
}

export function guideCommand(code: DiagnosticCode): string {
  return `npx statosphere guide ${code}`;
}

export const built = (file: string): "page" | "file" => (file.endsWith(".tsx") ? "page" : "file");

const indent = (text: string): string =>
  text
    .split("\n")
    .map((line) => `  ${line}`)
    .join("\n");

export function print({ code, file, message, fix, written }: Diagnostic, line: number, column: number, frame: readonly string[] = []): string {
  const out = [`${code}  ${file}:${line}:${column}${written === undefined ? "" : ` in what the plugin "${written.plugin}" writes`}`, "", ...frame, indent(message), ""];
  if (fix !== undefined) out.push(`  Fix:  ${fix.replaceAll("\n", "\n        ")}`, "");
  out.push(`  Docs: ${guideCommand(code)}`, `        ${docsLink(code)}`, "");
  return out.join("\n");
}
