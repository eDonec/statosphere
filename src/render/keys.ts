import ss2040, { type KeyProblem } from "../compiler/diagnostics/ss2040.ts";
import ss3030 from "../compiler/diagnostics/ss3030.ts";
import type { Diagnostic } from "../compiler/diagnostics/index.ts";
import { type RenderContext, stateOf } from "./context.ts";

export interface ListPlace {
  ctx: RenderContext;
  file: string;
  start: number;
  end: number;
}

const rowLimit = 2000;

function report({ ctx, file, start, end }: ListPlace, found: Pick<Diagnostic, "code" | "severity" | "message" | "fix">): void {
  const { diagnostics } = stateOf(ctx);
  if (diagnostics.some((d) => d.code === found.code && d.file === file && d.start === start)) return;
  diagnostics.push({ ...found, file, start, end });
}

export function checkCount(place: ListPlace, rows: number): void {
  if (rows <= rowLimit) return;
  report(place, { code: ss3030.code, severity: ss3030.severity, message: ss3030.message(rows), fix: ss3030.fix(rows) });
}

function problemOf(items: readonly unknown[], keys: readonly unknown[]): KeyProblem | undefined {
  const seen = new Set<string>();
  const values = new Set<unknown>();
  for (const [index, key] of keys.entries()) {
    if (typeof key !== "string" && typeof key !== "number") return { kind: "invalid", found: key === null ? "null" : typeof key };
    const text = String(key);
    if (seen.has(text)) return { kind: "repeated", key: JSON.stringify(text) };
    if (values.has(items[index])) return { kind: "item", key: JSON.stringify(text) };
    seen.add(text);
    values.add(items[index]);
  }
  return undefined;
}

export function checkKeys(place: ListPlace, items: readonly unknown[], keys: readonly unknown[]): void {
  const problem = problemOf(items, keys);
  if (problem !== undefined) report(place, { code: ss2040.code, severity: ss2040.severity, message: ss2040.message(problem), fix: ss2040.fix(problem) });
}
