import type { Diagnostic, DiagnosticCode } from "./index.ts";

export function docsLink(code: DiagnosticCode): string {
  return `https://statosphere.dev/diagnostics/${code.toLowerCase()}`;
}

const indent = (text: string): string =>
  text
    .split("\n")
    .map((line) => `  ${line}`)
    .join("\n");

export function print({ code, file, message, fix }: Diagnostic, line: number, column: number, frame: readonly string[] = []): string {
  const out = [`${code}  ${file}:${line}:${column}`, "", ...frame, indent(message), ""];
  if (fix !== undefined) out.push(`  Fix:  ${fix.replaceAll("\n", "\n        ")}`, "");
  out.push(`  Docs: ${docsLink(code)}`, "");
  return out.join("\n");
}
