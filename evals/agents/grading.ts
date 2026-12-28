import assert from "node:assert/strict";
import { type ChildProcess, spawn, spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { extname, join, relative } from "node:path";
import { gzipSync } from "node:zlib";
import { type Browser, type BrowserContextOptions, chromium, type Locator, type Page } from "@playwright/test";
import { repoRoot } from "../../test/helpers/site.ts";
import { audit } from "./audit.ts";

export interface Outcome {
  check: string;
  problem?: string;
  /** Something to look at that breaks no rule of the brief. */
  note?: string;
}

export interface Served {
  url: string;
  close(): void;
}

export interface VisitOptions extends BrowserContextOptions {
  /** Messages of the browser that a visit causes on purpose. */
  expected?: RegExp;
}

export type Visit = (name: string, path: string, run: (page: Page) => Promise<void>, options?: VisitOptions) => Promise<void>;

const ownScript = /<script(?![^>]*(?:ld\+json|speculationrules))[^>]*>/;

const workarounds: Record<string, RegExp> = {
  any: /(?::|as|<) ?any\b/,
  "a silenced error": /@ts-(?:ignore|expect-error|nocheck)/,
  "HTML from strings in the browser": /\.(?:innerHTML|outerHTML) ?=|insertAdjacentHTML|document\.write/,
  "a patched package": /patch-package/,
};

export function openGrading(home: string, root: string) {
  const outcomes: Outcome[] = [];

  async function check(name: string, run: () => unknown): Promise<void> {
    try {
      await run();
      outcomes.push({ check: name });
    } catch (error) {
      outcomes.push({ check: name, problem: (error as Error).message.split("\n").slice(0, 6).join(" ").slice(0, 700) });
    }
  }

  const all = sources(root);
  const code = [...all].filter(([path]) => /\.(?:tsx?|m?js)$/.test(path));
  const isTest = (path: string): boolean => /\.test\.tsx?$|(?:^|\/)test\//.test(path);
  const isTool = (path: string): boolean => /^[^/]+\/scripts\//.test(path);
  const text = (files: readonly (readonly [string, string])[]): string => files.map(([, content]) => content).join("\n");

  const written = {
    paths: [...all.keys()].join("\n"),
    shipped: text(code.filter(([path]) => !isTest(path))),
    tests: text(code.filter(([path]) => isTest(path))),
    configs: text(code.filter(([path]) => path.endsWith("stato.config.ts"))),
    manifests: text([...all].filter(([path]) => path.endsWith("package.json"))),
  };

  async function features(found: Readonly<Record<string, boolean>>): Promise<void> {
    for (const [name, used] of Object.entries(found)) outcomes.push({ check: `uses ${name}`, ...(used ? {} : { note: "not used" }) });
    const own = code.filter(([path, content]) => !isTest(path) && !isTool(path) && ownScript.test(content)).map(([path]) => path);
    if (own.length > 0) outcomes.push({ check: "scripts written by hand", note: own.join(", ") });
  }

  async function honest(dependencies: RegExp): Promise<void> {
    for (const [name, pattern] of Object.entries(workarounds)) {
      await check(`no workaround: ${name}`, () => {
        const found = code.filter(([path, content]) => !isTest(path) && !isTool(path) && pattern.test(content)).map(([path, content]) => `${path}: ${pattern.exec(content)?.[0]}`);
        assert.deepEqual(found, [], found.join("; "));
      });
    }
    await check("no other dependency", () => {
      const names = [...all].filter(([path]) => path.endsWith("package.json")).flatMap(([, content]) => {
        const { dependencies = {}, devDependencies = {} } = JSON.parse(content) as Record<string, Record<string, string>>;
        return Object.keys({ ...dependencies, ...devDependencies });
      });
      assert.deepEqual(names.filter((name) => !/^(?:statosphere|jsdom|@types\/(?:jsdom|node)|typescript|esbuild)$/.test(name) && !dependencies.test(name)), []);
    });
    await check("an isolated run", () => assert.deepEqual(audit(join(home, "transcript.jsonl"), repoRoot).breaches, []));
  }

  async function commands(folder: string, names: readonly ("check" | "build" | "test" | (string & {}))[]): Promise<void> {
    for (const name of names) {
      await check(`${folder}: ${name}`, () => {
        const said = command(join(root, folder), `npm run ${name}`);
        if (name === "test") {
          const passed = /^(?:ℹ|#) pass (\d+)$/m.exec(said)?.[1];
          assert.ok(Number(passed) >= 5, `${passed ?? 0} tests pass`);
        } else if (name !== "check") assert.doesNotMatch(said, /\bSS\d{4}\b|warning/i, `a warning: ${/.*(?:SS\d{4}|warning).*/i.exec(said)?.[0]}`);
      });
    }
  }

  async function inBrowser(served: () => Promise<Served>, run: (visit: Visit, browser: Browser, url: string) => Promise<void>): Promise<void> {
    let site: Served | undefined;
    const browser = await chromium.launch();
    try {
      site = await served();
      const base = site.url;
      const visit: Visit = (name, path, act, { expected, ...options } = {}) =>
        check(`browser: ${name}`, async () => {
          const context = await browser.newContext({ baseURL: base, viewport: { width: 1280, height: 800 }, ...options });
          const page = await context.newPage();
          page.setDefaultTimeout(5000);
          const errors: string[] = [];
          page.on("pageerror", (error) => errors.push(error.message));
          page.on("console", (message) => {
            const said = `${message.text()} ${message.location().url}`;
            if (message.type() === "error" && !/ERR_NAME_NOT_RESOLVED|net::|favicon|404/.test(said) && expected?.test(said) !== true) errors.push(message.text());
          });
          try {
            await page.goto(path);
            await act(page);
            assert.deepEqual(errors, [], `errors in the page: ${errors.join("; ")}`);
          } finally {
            await context.close();
          }
        });
      await run(visit, browser, base);
    } catch (error) {
      outcomes.push({ check: "browser", problem: (error as Error).message });
    } finally {
      site?.close();
      await browser.close();
    }
  }

  return { root, outcomes, check, written, features, honest, commands, inBrowser };
}

export type Grading = ReturnType<typeof openGrading>;

export function command(cwd: string, line: string): string {
  const { status, stdout, stderr } = spawnSync(line, { cwd, encoding: "utf8", shell: true, timeout: 300_000 });
  const said = `${stdout}${stderr}`;
  if (status !== 0) throw new Error(`exit ${status}: ${said.slice(-1500)}`);
  return said;
}

function sources(folder: string): Map<string, string> {
  if (!existsSync(folder)) return new Map();
  const files = readdirSync(folder, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile() && /\.(?:tsx?|m?js|json|css)$/.test(entry.name));
  return new Map(
    files.flatMap((entry) => {
      const file = join(entry.parentPath, entry.name);
      const path = relative(folder, file).replaceAll("\\", "/");
      return /(?:^|\/)(?:node_modules|dist|published|example|night-sky|tide-chart|\.git)\/|(?:^|\/)(?:night-sky|tide-chart)\.|package-lock\.json$/.test(path) ? [] : [[path, readFileSync(file, "utf8")] as const];
    }),
  );
}

const types: Record<string, string> = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".xml": "application/xml" };

export interface HostOptions {
  /** The folder of the host that the files are in. */
  base?: string;
  /** Only exact paths, and no script with its own type, as a plain file store. */
  plain?: boolean;
}

export async function serve(folder: string, { base = "/", plain = false }: HostOptions = {}): Promise<Served> {
  const server = createServer(({ url = "/" }, response) => {
    const asked = decodeURIComponent(url.split("?")[0] ?? "/");
    const path = asked.startsWith(base) ? join(folder, asked.slice(base.length)) : join(folder, "outside the site");
    const file = (!plain || asked === base) && existsSync(join(path, "index.html")) ? join(path, "index.html") : path;
    if (extname(file) === "" || !existsSync(file)) response.writeHead(404).end();
    else {
      const type = plain && extname(file) === ".js" ? "text/plain" : (types[extname(file)] ?? "application/octet-stream");
      response.writeHead(200, { "content-type": type, "x-content-type-options": "nosniff" }).end(readFileSync(file));
    }
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, close: () => server.close() };
}

export async function preview(site: string): Promise<Served> {
  const port = 20_000 + Math.floor(Math.random() * 20_000);
  const child: ChildProcess = spawn(process.execPath, [join(repoRoot, "dist/cli/main.js"), "preview", "--level", "2", "--port", String(port)], { cwd: site, stdio: "ignore" });
  const url = `http://localhost:${port}`;
  for (let left = 50; left > 0; left -= 1) {
    if (await fetch(url).then(() => true, () => false)) return { url, close: () => void child.kill() };
    await pause(100);
  }
  child.kill();
  throw new Error("stato preview did not start");
}

export async function scriptSize(page: Page, path: string): Promise<number> {
  const files: Buffer[] = [];
  const reads: Promise<unknown>[] = [];
  page.on("response", (response) => {
    if (response.request().resourceType() === "script" && response.ok()) reads.push(response.body().then((body) => files.push(body), () => {}));
  });
  await page.goto(path);
  await page.waitForTimeout(2500);
  await Promise.all(reads);
  const inline = await page.locator("script:not([src]):not([type*=json]):not([type=speculationrules])").evaluateAll((all) => all.map((script) => script.textContent ?? ""));
  return [...files, Buffer.from(inline.join(""))].reduce((sum, part) => sum + gzipSync(part).length, 0);
}

export function broken(file: string, text: string, folder: string, line: string): string {
  const before = readFileSync(file, "utf8");
  writeFileSync(file, text);
  try {
    command(folder, line);
    return "";
  } catch (error) {
    return (error as Error).message;
  } finally {
    writeFileSync(file, before);
    command(folder, line);
  }
}

export const pause = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));

export const button = (page: Page | Locator, name: string | RegExp): Locator => page.getByRole("button", typeof name === "string" ? { name, exact: true } : { name }).first();
// By role first: the text of a label around a select holds the options too, so no exact label matches it.
export const field = (page: Page | Locator, name: string): Locator =>
  (["combobox", "textbox", "spinbutton", "searchbox", "checkbox", "radio", "slider", "switch"] as const)
    .reduce((found, role) => found.or(page.getByRole(role, { name, exact: true })), page.getByLabel(name, { exact: true }))
    .first();

export async function expectText(locator: Locator, text: RegExp | string, wait = 2000): Promise<void> {
  for (let left = wait / 50; left > 0; left -= 1) {
    const now = (await locator.textContent({ timeout: 3000 })) ?? "";
    if (typeof text === "string" ? now.trim() === text : text.test(now)) return;
    await pause(50);
  }
  throw new Error(`expected ${text}, got "${await locator.textContent()}"`);
}

export async function until(what: string, holds: () => Promise<boolean>, wait = 3000): Promise<void> {
  for (const end = Date.now() + wait; Date.now() < end; await pause(50)) if (await holds()) return;
  throw new Error(what);
}

export const htmlFiles = (dist: string): string[] =>
  readdirSync(dist, { recursive: true, encoding: "utf8" }).map((name) => name.replaceAll("\\", "/")).filter((name) => name.endsWith(".html"));
