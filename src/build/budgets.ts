import { gzipSync } from "node:zlib";
import type { Diagnostic } from "../compiler/diagnostics/index.ts";
import ss2060, { type Budget } from "../compiler/diagnostics/ss2060.ts";
import type { Budgets } from "../config/define.ts";

export interface Measured {
  budget: Budget;
  bytes: number;
  at: string;
  file: string;
  start?: number;
  end?: number;
}

export type BudgetReport = Readonly<Record<Budget, { limit: number; largest: number; at: string | null }>>;

export const gzipBytes = (contents: string | Uint8Array): number => gzipSync(contents, { level: 9 }).byteLength;

export function budgetReport(limits: Budgets, measured: readonly Measured[]): BudgetReport {
  const largest = (budget: Budget) => {
    const found = measured.filter((entry) => entry.budget === budget).reduce<Measured | undefined>((best, entry) => (best === undefined || entry.bytes > best.bytes ? entry : best), undefined);
    return { limit: limits[budget], largest: found?.bytes ?? 0, at: found === undefined || found.bytes === 0 ? null : found.at };
  };
  return { component: largest("component"), pageJs: largest("pageJs"), pageHtml: largest("pageHtml"), captures: largest("captures") };
}

export function checkBudgets(limits: Budgets, measured: readonly Measured[]): Diagnostic[] {
  const over = new Map<string, Measured[]>();
  for (const entry of measured) {
    if (entry.bytes <= limits[entry.budget]) continue;
    const key = [entry.budget, entry.file, entry.start ?? 0].join("\0");
    over.set(key, [...(over.get(key) ?? []), entry]);
  }
  return [...over.values()].map((found) => {
    const { budget, at, bytes, file, start = 0, end = 0 } = found.reduce((best, entry) => (entry.bytes > best.bytes ? entry : best));
    const args = [budget, at, bytes, limits[budget], found.length - 1] as const;
    return { code: ss2060.code, severity: ss2060.severity, file, start, end, message: ss2060.message(...args), fix: ss2060.fix(...args) };
  });
}
