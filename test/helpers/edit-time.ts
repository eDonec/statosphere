import type { Page } from "@playwright/test";
import type { DevProject } from "./dev.ts";

export interface TimedEdit {
  name: string;
  file: string;
  from: string;
  to(edit: number): string;
  done(edit: number): string;
}

export function percentile(values: readonly number[], share: number): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * share) - 1)] ?? 0;
}

export async function timeEdits(page: Page, project: DevProject, edits: readonly TimedEdit[], rounds: number): Promise<Record<string, number[]>> {
  const times: Record<string, number[]> = {};
  const last = new Map<TimedEdit, string>();
  for (let edit = 1; edit <= rounds; edit += 1) {
    for (const timed of edits) {
      await page.evaluate(`globalThis.root = document.querySelector("[data-c]"); globalThis.seen = new Promise((done) => {
        const look = () => { if (${timed.done(edit)}) done(Date.now()); else setTimeout(look, 1); };
        look();
      }); undefined`);
      const text = timed.to(edit);
      const start = Date.now();
      project.edit(timed.file, last.get(timed) ?? timed.from, text);
      const took = (await page.evaluate<number>("globalThis.seen")) - start;
      last.set(timed, text);
      times[timed.name] = [...(times[timed.name] ?? []), took];
      await page.waitForTimeout(80);
    }
  }
  for (const [timed, text] of last) project.edit(timed.file, text, timed.from);
  await page.waitForTimeout(500);
  return times;
}

export function summary(times: Record<string, number[]>): string {
  return Object.entries(times)
    .map(([name, list]) => `${name}: median ${percentile(list, 0.5)} ms, 95th percentile ${percentile(list, 0.95)} ms, ${list.length} edits`)
    .join("\n");
}
