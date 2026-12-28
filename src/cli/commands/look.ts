import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { type Manifest, manifestName, redirectAt } from "../../build/manifest.ts";
import { toRootPath } from "../../compiler/plugin.ts";
import type { ResolvedConfig } from "../../config/define.ts";
import { loadConfig } from "../../config/load.ts";
import { scrollThrough, type Unstarted } from "../../dev/browser/look.ts";
import { startStaticServer } from "../../dev/static.ts";
import { byCodeUnit } from "../../router/routes.ts";
import { type Flags, isVisitsFile } from "../args.ts";
import { type Browser, openBrowser } from "../browser.ts";
import { addTo, capture, componentNames, inPage, listen, loadLimit, pause, prepare, type Report, reportUnstarted, reportWide, type Site, untilStarted } from "../inspect.ts";
import type { Io } from "../main.ts";
import { readVisits, startVisits, type VisitReport } from "../visits.ts";
import { projectOf, refuseLibrary } from "./build.ts";

interface PageLook extends Report {
  url: string;
  status: number;
  waiting: string[];
  picture: string | null;
}

const atOnce = 4;
const waits = (component: Unstarted): boolean => component.waits;

async function lookAt(browser: Browser, site: Site, url: string, picture: string | undefined): Promise<PageLook> {
  const look: PageLook = { url, status: 0, problems: [], notes: [], waiting: [], picture: null };
  const visitor = await browser.visitor();
  try {
    const tab = await visitor.tab();
    const watch = listen(tab, site, look, {
      page: (_, status) => {
        look.status = status;
      },
    });
    await prepare(tab, site.width);
    const { errorText } = await tab.send<{ errorText?: string }>("Page.navigate", { url: site.origin + url });
    if (errorText !== undefined) {
      addTo(look, "status", `The page did not open: ${errorText}`);
      return look;
    }
    const inTime = await Promise.race([watch.loaded.then(() => true), pause(loadLimit, false).then(() => false)]);
    if (!inTime) addTo(look, "status", `The page did not finish loading in ${loadLimit / 1000} seconds`);
    await inPage(tab, scrollThrough);
    const still = await untilStarted(tab, watch, waits);
    if (look.status !== 200) look.problems.unshift({ kind: "status", message: `The server answered ${look.status}` });
    look.waiting = reportUnstarted(site, look, still, waits);
    await reportWide(tab, site.width, look);
    if (picture !== undefined) {
      await capture(tab, picture);
      look.picture = toRootPath(site.root, picture);
    }
    return look;
  } finally {
    await visitor.close();
  }
}

function pagesOf(manifest: Manifest, { base, urls }: ResolvedConfig): string[] {
  return Object.entries(manifest.files)
    .filter(([path, { type, cache }]) => type.startsWith("text/html") && cache === "no-cache" && path !== manifest.notFound)
    .map(([path]) => base + (urls === "file" ? path : path.replace(/(^|\/)index\.html$/, "$1")).split("/").map(encodeURIComponent).join("/"))
    .filter((url) => redirectAt(manifest, url) === undefined)
    .sort(byCodeUnit);
}

const fileName = (text: string): string => text.replace(/[^\p{L}\p{N}.-]+/gu, "_");

function pictureNames(urls: readonly string[], width: number | undefined): string[] {
  const names: string[] = [];
  for (const url of urls) {
    const plain = fileName(decodeURIComponent(new URL(url, "http://localhost").pathname).replace(/^\/|\/$|\.html$/g, "")) || "index";
    const name = `${plain}${width === undefined ? "" : `-${width}`}`;
    names.push(`${names.includes(`${name}.png`) ? `${name}-${names.length + 1}` : name}.png`);
  }
  return names;
}

function textOf({ url, problems, notes, waiting, picture }: PageLook): string {
  return linesOf(url, { problems, notes }, [...(waiting.length === 0 ? [] : [`waiting for the visitor: ${waiting.join(", ")}`]), ...(picture === null ? [] : [picture])]);
}

function linesOf(name: string, { problems, notes }: Report, beside: readonly string[]): string {
  const line = `${problems.length === 0 ? "ok" : "--"}  ${name}${beside.length === 0 ? "" : `  ${beside.join("  ")}`}`;
  if (problems.length === 0) return notes.length === 0 ? line : `${line}  note: ${notes.join("; ")}`;
  return [line, ...problems.map(({ kind, message }) => `    ${kind}: ${message.replaceAll("\n", "\n      ")}`), ...notes.map((message) => `    note: ${message}`)].join("\n");
}

const signals = ["SIGINT", "SIGTERM"] as const;

async function inBrowser<Item, Result>(items: readonly Item[], task: (browser: Browser, item: Item, index: number) => Promise<Result>): Promise<Result[]> {
  const browser = await openBrowser();
  let stopped = false;
  const stop = (): void => {
    stopped = true;
    void browser.close();
  };
  for (const signal of signals) process.once(signal, stop);
  try {
    const results: Result[] = [];
    const left = [...items.entries()];
    const worker = async (): Promise<void> => {
      for (let next = left.shift(); next !== undefined; next = left.shift()) results[next[0]] = await task(browser, next[1], next[0]);
    };
    await Promise.all(Array.from({ length: Math.min(atOnce, items.length) }, worker));
    if (stopped) throw new Error("Stopped.");
    return results;
  } catch (error) {
    throw stopped ? new Error("Stopped.") : error;
  } finally {
    for (const signal of signals) process.off(signal, stop);
    await browser.close();
  }
}

export async function look(cwd: string, paths: readonly string[], flags: Flags, io: Io): Promise<number> {
  const { root, configPath } = projectOf(cwd, flags.config);
  const config = await loadConfig(root, configPath);
  refuseLibrary(config, "look");
  const outDir = resolve(root, config.outDir);
  const manifestFile = join(outDir, manifestName);
  if (!existsSync(manifestFile)) throw new Error(`There is no built site at ${outDir}. Run npx statosphere build first.`);
  const manifest = JSON.parse(readFileSync(manifestFile, "utf8")) as Manifest;
  const { log } = console;
  // What a visit prints must not stand in the JSON.
  if (flags.report === "json") console.log = console.error;
  try {
    return await lookIn({ cwd, root, outDir, config, manifest }, paths, flags, io);
  } finally {
    console.log = log;
  }
}

interface Built {
  cwd: string;
  root: string;
  outDir: string;
  config: ResolvedConfig;
  manifest: Manifest;
}

async function lookIn({ cwd, root, outDir, config, manifest }: Built, paths: readonly string[], flags: Flags, io: Io): Promise<number> {
  const [first] = paths;
  const visits = first !== undefined && isVisitsFile(first) ? await readVisits(cwd, first, paths.slice(1)) : undefined;
  const misplaced = visits === undefined ? paths.find(isVisitsFile) : undefined;
  if (misplaced !== undefined) throw new Error(`${misplaced} is a file of visits, which stands first: npx statosphere look ${misplaced}`);
  const folder = join(root, "node_modules", ".cache", "statosphere-look");
  const server = await startStaticServer({ root: outDir, level: config.urls === "file" ? 0 : 2, port: 0, base: config.base });
  try {
    const site: Site = { root, outDir, config, origin: server.url.slice(0, -1), width: flags.width ?? 1280, nameOf: componentNames(root, config) };
    if (visits !== undefined) {
      const names = new Set<string>();
      const pictureOf = (name: string): string => {
        let unused = fileName(name);
        for (let n = 2; names.has(unused); n += 1) unused = `${fileName(name)}-${n}`;
        names.add(unused);
        return join(folder, `${unused}.png`);
      };
      const started = startVisits(site, pictureOf);
      const done = await inBrowser(visits, started.run).finally(started.end);
      return print(io, flags, "visit", done, { visits: done }, ({ name, pictures, ...report }: VisitReport) => linesOf(name, report, pictures));
    }
    const urls = paths.length === 0 ? pagesOf(manifest, config) : paths.map((path) => (path.startsWith("/") ? path : `/${path}`));
    const pictures = paths.length === 0 ? [] : pictureNames(urls, flags.width).map((name) => join(folder, name));
    const pages = await inBrowser(urls, (browser, url, index) => lookAt(browser, site, url, pictures[index]));
    return print(io, flags, "page", pages, { pages }, textOf);
  } finally {
    await server.close();
  }
}

function print<Item extends Report>(io: Io, { report }: Flags, noun: string, items: readonly Item[], json: object, text: (item: Item) => string): number {
  const wrong = items.filter(({ problems }) => problems.length > 0).length;
  if (report === "json") io.out(JSON.stringify({ ok: wrong === 0, ...json }, null, 2));
  else {
    for (const item of items) io.out(text(item));
    io.out(`${items.length} ${items.length === 1 ? noun : `${noun}s`}, ${wrong === 0 ? "no problem" : `${wrong} with problems`}.`);
  }
  return wrong === 0 ? 0 : 1;
}
