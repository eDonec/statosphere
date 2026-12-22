import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Page } from "@playwright/test";

export interface Harness {
  log: string[];
  late: (() => void) | undefined;
  dispatchEvent(event: unknown): boolean;
}

const fixture = (name: string, file: string): string => readFileSync(join(import.meta.dirname, "..", "..", "fixtures", name, file), "utf8");

export async function attach(
  page: Page,
  name: string,
  components: Readonly<Record<string, string>>,
  waitUntil: "load" | "domcontentloaded" = "load",
  before: () => Promise<void> = async () => {},
): Promise<string[]> {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.setContent(`<!doctype html><title>${name}</title><body>${fixture(name, "page.html")}</body>`, { waitUntil });
  await before();
  const { transform } = await import("esbuild");
  const source = fixture(name, "client.ts").replace(/^import .*$/m, "").replaceAll("export function", "function");
  const { code } = await transform(source, { loader: "ts" });
  await page.evaluate(
    ({ code, components }) => {
      const scope = globalThis as unknown as Harness & { document: { querySelector(s: string): unknown } };
      scope.log = [];
      const names = Object.values(components).map((component) => `$${component}`);
      const attached = new Function(
        "report",
        "fetch",
        `${code}\nreturn [${names.join(", ")}];`,
      )((line: string) => void scope.log.push(line), () => new Promise<void>((resolve) => { scope.late = resolve; })) as ((root: unknown) => void)[];
      Object.keys(components).forEach((selector, index) => {
        attached[index]?.(scope.document.querySelector(selector));
      });
    },
    { code, components },
  );
  return errors;
}
