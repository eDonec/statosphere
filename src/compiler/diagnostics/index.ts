import { print } from "./print.ts";
import ss1001 from "./ss1001.ts";
import ss1002 from "./ss1002.ts";
import ss1003 from "./ss1003.ts";
import ss1010 from "./ss1010.ts";
import ss1011 from "./ss1011.ts";
import ss1012 from "./ss1012.ts";
import ss1013 from "./ss1013.ts";
import ss1020 from "./ss1020.ts";
import ss1030 from "./ss1030.ts";
import ss1031 from "./ss1031.ts";
import ss1100 from "./ss1100.ts";
import ss1101 from "./ss1101.ts";
import ss1102 from "./ss1102.ts";
import ss1103 from "./ss1103.ts";
import ss1104 from "./ss1104.ts";
import ss1105 from "./ss1105.ts";
import ss1110 from "./ss1110.ts";
import ss1111 from "./ss1111.ts";
import ss1112 from "./ss1112.ts";
import ss1120 from "./ss1120.ts";
import ss1130 from "./ss1130.ts";
import ss1131 from "./ss1131.ts";
import ss1132 from "./ss1132.ts";
import ss1133 from "./ss1133.ts";
import ss1134 from "./ss1134.ts";
import ss1141 from "./ss1141.ts";
import ss1142 from "./ss1142.ts";
import ss1150 from "./ss1150.ts";
import ss1151 from "./ss1151.ts";
import ss1200 from "./ss1200.ts";
import ss1210 from "./ss1210.ts";
import ss1400 from "./ss1400.ts";
import ss1300 from "./ss1300.ts";
import ss1301 from "./ss1301.ts";
import ss1310 from "./ss1310.ts";
import ss1330 from "./ss1330.ts";
import ss1331 from "./ss1331.ts";
import ss1332 from "./ss1332.ts";
import ss1420 from "./ss1420.ts";
import ss1900 from "./ss1900.ts";
import ss2001 from "./ss2001.ts";
import ss2002 from "./ss2002.ts";
import ss2003 from "./ss2003.ts";
import ss2004 from "./ss2004.ts";
import ss2005 from "./ss2005.ts";
import ss2006 from "./ss2006.ts";
import ss2010 from "./ss2010.ts";
import ss2020 from "./ss2020.ts";
import ss2021 from "./ss2021.ts";
import ss2022 from "./ss2022.ts";
import ss2023 from "./ss2023.ts";
import ss2024 from "./ss2024.ts";
import ss2025 from "./ss2025.ts";
import ss2026 from "./ss2026.ts";
import ss2027 from "./ss2027.ts";
import ss2028 from "./ss2028.ts";
import ss2030 from "./ss2030.ts";
import ss2040 from "./ss2040.ts";
import ss2050 from "./ss2050.ts";
import ss2060 from "./ss2060.ts";
import ss2070 from "./ss2070.ts";
import ss2080 from "./ss2080.ts";
import ss3010 from "./ss3010.ts";
import ss3020 from "./ss3020.ts";
import ss3030 from "./ss3030.ts";
import ss4001 from "./ss4001.ts";
import ss4002 from "./ss4002.ts";
import ss4003 from "./ss4003.ts";
import ss4004 from "./ss4004.ts";
import ss4005 from "./ss4005.ts";
import ss4006 from "./ss4006.ts";

export type DiagnosticCode = `SS${number}`;

export interface Diagnostic {
  code: DiagnosticCode;
  severity: "error" | "warning";
  file: string;
  start: number;
  end: number;
  message: string;
  fix?: string;
  // Where a plugin of the site wrote the module: its name, and the text the offsets are of.
  written?: { plugin: string; source: string };
}

export interface DiagnosticDefinition<Args extends readonly unknown[] = readonly unknown[]> {
  code: DiagnosticCode;
  severity: "error" | "warning";
  message(...args: Args): string;
  fix?(...args: Args): string;
}

const all: readonly DiagnosticDefinition[] = [
  ss1001,
  ss1002,
  ss1003,
  ss1010,
  ss1011,
  ss1012,
  ss1013,
  ss1020,
  ss1030,
  ss1031,
  ss1100,
  ss1101,
  ss1102,
  ss1103,
  ss1104,
  ss1105,
  ss1110,
  ss1111,
  ss1112,
  ss1120,
  ss1130,
  ss1131,
  ss1132,
  ss1133,
  ss1134,
  ss1141,
  ss1142,
  ss1150,
  ss1151,
  ss1200,
  ss1210,
  ss1400,
  ss1300,
  ss1301,
  ss1310,
  ss1330,
  ss1331,
  ss1332,
  ss1420,
  ss1900,
  ss2001,
  ss2002,
  ss2003,
  ss2004,
  ss2005,
  ss2006,
  ss2010,
  ss2020,
  ss2021,
  ss2022,
  ss2023,
  ss2024,
  ss2025,
  ss2026,
  ss2027,
  ss2028,
  ss2030,
  ss2040,
  ss2050,
  ss2060,
  ss2070,
  ss2080,
  ss3010,
  ss3020,
  ss3030,
  ss4001,
  ss4002,
  ss4003,
  ss4004,
  ss4005,
  ss4006,
];

export const definitions: ReadonlyMap<DiagnosticCode, DiagnosticDefinition> = new Map(
  all.map((definition) => [definition.code, definition]),
);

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

export function position(sourceText: string, offset: number): { line: number; column: number } {
  const { number, start } = lineAt(sourceText, offset);
  return { line: number, column: offset - start + 1 };
}

export function location(sourceText: string, file: string, offset: number): string {
  const { line, column } = position(sourceText, offset);
  return `${file}:${line}:${column}`;
}

export function format(diagnostic: Diagnostic, fileText: string): string {
  const sourceText = diagnostic.written?.source ?? fileText;
  const start = Math.min(Math.max(diagnostic.start, 0), sourceText.length);
  const line = lineAt(sourceText, start);
  const column = start - line.start + 1;
  const text = sourceText.slice(line.start, line.end);
  const gutter = String(line.number);
  const lead = text.slice(0, column - 1).replace(/[^\t]/g, " ");
  const width = Math.max(1, Math.min(diagnostic.end, line.end) - start);
  return print(diagnostic, line.number, column, [`  ${gutter} | ${text}`, `  ${" ".repeat(gutter.length)} | ${lead}${"^".repeat(width)}`]);
}

export function unique(diagnostics: readonly Diagnostic[]): Diagnostic[] {
  const seen = new Set<string>();
  return diagnostics.filter((d) => {
    const key = JSON.stringify([d.code, d.file, d.start, d.end, d.message]);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
