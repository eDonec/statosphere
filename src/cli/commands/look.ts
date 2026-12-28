import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { type Manifest, manifestName, redirectAt } from "../../build/manifest.ts";
import { toRootPath } from "../../compiler/plugin.ts";
import type { ResolvedConfig } from "../../config/define.ts";
import { loadConfig } from "../../config/load.ts";
import { scrollThrough, type Unstarted } from "../../dev/browser/look.ts";
import { segments, startStaticServer } from "../../dev/static.ts";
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
const pageLimit = 30_000;
const waits = (component: Unstarted): boolean => component.waits;

async function lookAt(browser: Browser, site: Site, url: string, picture: string | undefined): Promise<PageLook> {
  const look: PageLook = { url, status: 0, problems: [], notes: [], waiting: [], picture: null };
  const visitor = await browser.visitor();
  const visit = async (): Promise<PageLook> => {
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
  };
  const late = pause(pageLimit, false).then((): PageLook => ({
    ...look,
    problems: [...look.problems, { kind: "failed", message: `The page was not done after ${pageLimit / 1000} seconds. A script on it may run without end.` }],
  }));
  try {
    return await Promise.race([visit(), late]);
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

function picturesIn(folder: string): (name: string) => string {
  const names = new Set<string>();
  return (name) => {
    const plain = name.replace(/[^\p{L}\p{N}.-]+/gu, "_");
    let unused = plain;
    for (let n = 2; names.has(unused); n += 1) unused = `${plain}-${n}`;
    names.add(unused);
    return join(folder, `${unused}.png`);
  };
}

function nameOfPage(url: string, width: number | undefined): string {
  const { pathname } = new URL(url, "http://localhost");
  const plain = (segments(pathname)?.parts.join("/") ?? pathname).replace(/\.html$/, "") || "index";
  return `${plain}${width === undefined ? "" : `-${width}`}`;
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
  const opening = openBrowser();
  let stopped = false;
  const stop = (): void => {
    stopped = true;
    void opening.then((browser) => browser.close(), () => {});
  };
  for (const signal of signals) process.once(signal, stop);
  try {
    const browser = await opening;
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
    await opening.then((browser) => browser.close(), () => {});
    for (const signal of signals) process.off(signal, stop);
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
  const [first] = paths;
  const withVisits = first !== undefined && isVisitsFile(first);
  const misplaced = withVisits ? undefined : paths.find(isVisitsFile);
  if (misplaced !== undefined) throw new Error(`${misplaced} is a file of visits, which stands first: npx statosphere look ${misplaced}`);
  const pictureOf = picturesIn(join(root, "node_modules", ".cache", "statosphere-look"));
  const { log } = console;
  // What a visit prints must not stand in the JSON.
  if (flags.report === "json") console.log = console.error;
  const server = await startStaticServer({ root: outDir, level: config.urls === "file" ? 0 : 2, port: 0, base: config.base });
  try {
    const site: Site = { root, outDir, config, origin: server.url.slice(0, -1), width: flags.width ?? 1280, nameOf: componentNames(root, config) };
    if (withVisits) {
      const visits = await readVisits(cwd, first, paths.slice(1));
      const started = startVisits(site, pictureOf);
      const done = await inBrowser(visits, started.run).finally(started.end);
      return print(io, flags, "visit", done, { visits: done }, ({ name, pictures, ...report }: VisitReport) => linesOf(name, report, pictures));
    }
    const urls = paths.length === 0 ? pagesOf(manifest, config) : paths.map((path) => (path.startsWith("/") ? path : `/${path}`));
    const pictures = paths.length === 0 ? [] : urls.map((url) => pictureOf(nameOfPage(url, flags.width)));
    const pages = await inBrowser(urls, (browser, url, index) => lookAt(browser, site, url, pictures[index]));
    return print(io, flags, "page", pages, { pages }, textOf);
  } finally {
    console.log = log;
    await server.close();
  }
}

// Text of a page may hold control characters, which a terminal obeys.
const plainText = (text: string): string => text.replace(/[^\P{Cc}\n\t]/gu, "\u{fffd}");

function print<Item extends Report>(io: Io, { report }: Flags, noun: string, items: readonly Item[], json: object, text: (item: Item) => string): number {
  const wrong = items.filter(({ problems }) => problems.length > 0).length;
  if (report === "json") io.out(JSON.stringify({ ok: wrong === 0, ...json }, null, 2));
  else {
    for (const item of items) io.out(plainText(text(item)));
    io.out(`${items.length} ${items.length === 1 ? noun : `${noun}s`}, ${wrong === 0 ? "no problem" : `${wrong} with problems`}.`);
  }
  return wrong === 0 ? 0 : 1;
}
