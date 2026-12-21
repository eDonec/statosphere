import type { Page } from "@playwright/test";
import type { DevProject } from "./dev.ts";

export interface TimedEdit {
  name: string;
  file: string;
  from: string;
  to: string;
  done: string;
  undone?: string;
}

export function percentile(values: readonly number[], share: number): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * share) - 1)] ?? 0;
}

export async function timeEdits(page: Page, project: DevProject, edits: readonly TimedEdit[], rounds: number): Promise<Record<string, number[]>> {
  const times: Record<string, number[]> = {};
  const run = async (edit: TimedEdit, from: string, to: string, back: boolean): Promise<number> => {
    const test = back ? (edit.undone ?? `!(${edit.done})`) : edit.done;
    await page.evaluate(`globalThis.root = document.querySelector("[data-c]"); globalThis.seen = new Promise((done) => {
      const look = () => { if (${test}) done(Date.now()); else setTimeout(look, 1); };
      look();
    }); undefined`);
    const start = Date.now();
    project.edit(edit.file, from, to);
    return (await page.evaluate<number>("globalThis.seen")) - start;
  };
  for (let round = 0; round < rounds; round += 1) {
    for (const edit of edits) {
      const list = times[edit.name] ?? [];
      times[edit.name] = list;
      list.push(await run(edit, edit.from, edit.to, false));
      await page.waitForTimeout(80);
      list.push(await run(edit, edit.to, edit.from, true));
      await page.waitForTimeout(80);
    }
  }
  return times;
}

export function summary(times: Record<string, number[]>): string {
  return Object.entries(times)
    .map(([name, list]) => `${name}: median ${percentile(list, 0.5)} ms, 95th percentile ${percentile(list, 0.95)} ms, ${list.length} edits`)
    .join("\n");
}
