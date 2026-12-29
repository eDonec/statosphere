import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Page } from "@playwright/test";
import { repoRoot } from "./site.ts";

export interface Harness {
  log: string[];
  late: (() => void) | undefined;
  dispatchEvent(event: unknown): boolean;
}

const fixture = (name: string, file: string): string => readFileSync(join(repoRoot, "fixtures", name, file), "utf8");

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
  const { build } = await import("esbuild");
  const { outputFiles } = await build({
    stdin: { contents: fixture(name, "client.ts").replaceAll(/^import .* from "\.\/.*$/gm, ""), loader: "ts" },
    bundle: true,
    write: false,
    format: "iife",
    globalName: "$module",
    plugins: [{ name: "helpers", setup: ({ onResolve }) => onResolve({ filter: /^stato:helper\// }, ({ path }) => ({ path: join(repoRoot, "src", "client", `${path.slice("stato:helper/".length)}.ts`) })) }],
  });
  const code = outputFiles[0]?.text;
  await page.evaluate(
    ({ code, components }) => {
      const scope = globalThis as unknown as Harness & { document: { querySelector(s: string): unknown } };
      scope.log = [];
      const names = Object.values(components).map((component) => `$module.$${component}`);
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
