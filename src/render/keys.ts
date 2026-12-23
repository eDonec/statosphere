import ss2040, { type KeyProblem } from "../compiler/diagnostics/ss2040.ts";
import ss3030 from "../compiler/diagnostics/ss3030.ts";
import type { Diagnostic } from "../compiler/diagnostics/index.ts";
import { type RenderContext, reportOnce } from "./context.ts";

export interface ListPlace {
  ctx: RenderContext;
  file: string;
  start: number;
  end: number;
}

const rowLimit = 2000;

function report({ ctx, file, start, end }: ListPlace, found: Pick<Diagnostic, "code" | "severity" | "message" | "fix">): void {
  reportOnce(ctx, { ...found, file, start, end });
}

export function checkCount(place: ListPlace, rows: number): void {
  if (rows <= rowLimit) return;
  report(place, { code: ss3030.code, severity: ss3030.severity, message: ss3030.message(rows), fix: ss3030.fix(rows) });
}

function problemOf(items: readonly unknown[] | undefined, keys: readonly unknown[]): KeyProblem | undefined {
  const seen = new Set<string>();
  const values = new Set<unknown>();
  for (const [index, key] of keys.entries()) {
    if (typeof key !== "string" && typeof key !== "number") return { kind: "invalid", found: key === null ? "null" : typeof key };
    const text = String(key);
    if (seen.has(text)) return { kind: "repeated", key: JSON.stringify(text) };
    seen.add(text);
    if (items === undefined) continue;
    if (values.has(items[index])) return { kind: "item", key: JSON.stringify(text) };
    values.add(items[index]);
  }
  return undefined;
}

// Without `items` the same item may stand in the list twice.
export function checkKeys(place: ListPlace, items: readonly unknown[] | undefined, keys: readonly unknown[]): void {
  const problem = problemOf(items, keys);
  if (problem !== undefined) report(place, { code: ss2040.code, severity: ss2040.severity, message: ss2040.message(problem), fix: ss2040.fix(problem) });
}
