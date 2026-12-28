import { existsSync, readdirSync, readFileSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { SourceMap } from "node:module";
import { dirname, join, relative, resolve } from "node:path";
import { type Manifest, manifestName, redirectAt } from "../../build/manifest.ts";
import { idKey, idOf } from "../../compiler/analyse/ids.ts";
import { isBehaviour, toRootPath } from "../../compiler/plugin.ts";
import type { ResolvedConfig } from "../../config/define.ts";
import { loadConfig } from "../../config/load.ts";
import { pageSize, scrollThrough, sticksOut, unstarted } from "../../dev/browser/look.ts";
import { startStaticServer } from "../../dev/static.ts";
import { byCodeUnit } from "../../router/routes.ts";
import type { Flags } from "../args.ts";
import { type Browser, openBrowser, type Tab } from "../browser.ts";
import type { Io } from "../main.ts";
import { projectOf, refuseLibrary } from "./build.ts";

interface Problem {
  kind: "status" | "error" | "console" | "request" | "blocked" | "not started" | "wide";
  message: string;
}

interface PageLook {
  url: string;
  status: number;
  problems: Problem[];
  notes: string[];
  waiting: string[];
  picture: string | null;
}

interface Place {
  url?: string;
  lineNumber: number;
  columnNumber: number;
}

interface RemoteValue {
  value?: unknown;
  description?: string;
  preview?: { overflow: boolean; properties: readonly { name: string; value?: string }[] };
}

interface Thrown {
  text: string;
  url?: string;
  lineNumber: number;
  columnNumber: number;
  exception?: RemoteValue;
  stackTrace?: { callFrames: readonly Place[] };
}

interface Site {
  root: string;
  outDir: string;
  config: ResolvedConfig;
  origin: string;
  width: number;
  nameOf(id: string): Named | undefined;
}

interface Named {
  name: string;
  file: string;
}

const height = 800;
const atOnce = 4;
const loadLimit = 10_000;
const quietLimit = 5000;
const tallest = 16_384;

const pause = (ms: number, ref = true): Promise<void> => new Promise((done) => (ref ? setTimeout(done, ms) : setTimeout(done, ms).unref()));

async function inPage<Result>(tab: Tab, run: () => Result | Promise<Result>): Promise<Result> {
  const { result, exceptionDetails } = await tab.send<{ result: { value: Result }; exceptionDetails?: Thrown }>("Runtime.evaluate", {
    expression: `(${run.toString()})()`,
    awaitPromise: true,
    returnByValue: true,
  });
  if (exceptionDetails !== undefined) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
  return result.value;
}

function shownValue({ value, description, preview }: RemoteValue): string {
  if (preview !== undefined && description === "Object") {
    return `{ ${preview.properties.map((property) => `${property.name}: ${property.value ?? "..."}`).join(", ")}${preview.overflow ? ", ..." : ""} }`;
  }
  if (typeof value === "string") return value;
  return (description ?? String(value)).split(/\n\s+at /, 1)[0] ?? "";
}

function placeIn({ root, outDir, config, origin }: Site, frames: readonly Place[]): string {
  let first: string | undefined;
  for (const { url, lineNumber, columnNumber } of frames) {
    if (url === undefined || !url.startsWith(origin + config.base)) continue;
    const path = decodeURIComponent(new URL(url).pathname.slice(config.base.length));
    first ??= `${config.base}${path}:${lineNumber + 1}:${columnNumber + 1}`;
    const map = join(outDir, `${path}.map`);
    if (path === "" || !existsSync(map)) continue;
    const entry = new SourceMap(JSON.parse(readFileSync(map, "utf8"))).findEntry(lineNumber, columnNumber);
    if (!("originalSource" in entry)) continue;
    const source = toRootPath(root, resolve(root, dirname(path), entry.originalSource));
    return ` (${source}:${entry.originalLine + 1}:${entry.originalColumn + 1})`;
  }
  return first === undefined ? "" : ` (${first})`;
}

function componentNames(root: string, config: ResolvedConfig): (id: string) => Named | undefined {
  const srcDir = resolve(root, config.srcDir);
  const installed = join(root, "node_modules");
  const children = (folder: string): string[] => (existsSync(folder) ? readdirSync(folder).map((name) => join(folder, name)) : []);
  const packages = children(installed).flatMap((path) => (path.startsWith(join(installed, "@")) ? children(path) : [path]));
  const isSource = (path: string): boolean => {
    try {
      return (JSON.parse(readFileSync(join(path, "package.json"), "utf8")) as { statosphere?: unknown }).statosphere === true;
    } catch {
      return false;
    }
  };
  const modulesIn = (folder: string): string[] =>
    existsSync(folder)
      ? readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
          const path = join(folder, entry.name);
          if (entry.isDirectory()) return entry.name === "node_modules" ? [] : modulesIn(path);
          return /\.tsx?$/.test(entry.name) ? [path] : [];
        })
      : [];
  let keys: { key: string; named: Named }[] | undefined;
  const all = (): { key: string; named: Named }[] =>
    [srcDir, ...packages.filter(isSource)].flatMap(modulesIn).flatMap((path) => {
      const file = toRootPath(root, path);
      const key = (exportName: string): string => idKey({ file, root, srcDir }, { name: exportName, exportName });
      if (isBehaviour(path)) return [{ key: key("default"), named: { name: relative(dirname(path), path).replace(/\..*$/, ""), file } }];
      const text = readFileSync(path, "utf8");
      const names = [...text.matchAll(/\b(?:function|const|let)\s+([\w$]+)/g)].map(([, name = ""]) => name);
      const main = /\bexport\s+default\s+(?:async\s+)?(?:function\s+)?([A-Z][\w$]*)/.exec(text)?.[1];
      return [...names.map((name) => ({ key: key(name), named: { name, file } })), ...(main === undefined ? [] : [{ key: key("default"), named: { name: main, file } }])];
    });
  return (id) => {
    keys ??= all();
    return keys.find(({ key }) => idOf(key, id.length) === id)?.named;
  };
}

async function capture(tab: Tab, file: string): Promise<void> {
  const { width, height: whole } = await inPage(tab, pageSize);
  const { data } = await tab.send<{ data: string }>("Page.captureScreenshot", {
    format: "png",
    captureBeyondViewport: true,
    clip: { x: 0, y: 0, width, height: Math.min(whole, tallest), scale: 1 },
  });
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, Buffer.from(data, "base64"));
}

function listen(tab: Tab, site: Site, look: PageLook): { loaded: Promise<void>; quiet(ms: number): boolean } {
  const add = (kind: Problem["kind"], message: string): void => {
    if (!look.problems.some((other) => other.kind === kind && other.message === message)) look.problems.push({ kind, message });
  };
  const note = (message: string): void => {
    if (!look.notes.includes(message)) look.notes.push(message);
  };
  const shown = (url: string): string => (url.startsWith(`${site.origin}/`) ? url.slice(site.origin.length) : url);
  const failed = (url: string, how: string): void => (url.startsWith(`${site.origin}/`) ? add("request", `${shown(url)} ${how}`) : note(`${url} ${how}`));
  const requests = new Map<string, { url: string; page: boolean }>();
  const open = new Set<string>();
  let since = performance.now();
  const closed = (id: string): void => {
    open.delete(id);
    since = performance.now();
  };

  tab.on<{ requestId: string; loaderId: string; type?: string; request: { url: string } }>("Network.requestWillBeSent", ({ requestId, loaderId, type, request }) => {
    requests.set(requestId, { url: request.url, page: requestId === loaderId });
    since = performance.now();
    // A stream or a playing video never ends.
    if (type !== "Media" && type !== "EventSource") open.add(requestId);
  });
  tab.on<{ requestId: string; response: { status: number } }>("Network.responseReceived", ({ requestId, response: { status } }) => {
    const request = requests.get(requestId);
    if (request?.page === true) look.status = status;
    // The browser asks for this one by itself on a site that names no icon.
    else if (request !== undefined && status >= 400 && request.url !== `${site.origin}/favicon.ico`) failed(request.url, `answered ${status}`);
  });
  tab.on<{ requestId: string }>("Network.loadingFinished", ({ requestId }) => closed(requestId));
  tab.on<{ requestId: string; errorText: string; canceled?: boolean; blockedReason?: string }>("Network.loadingFailed", ({ requestId, errorText, canceled, blockedReason }) => {
    closed(requestId);
    const request = requests.get(requestId);
    if (request !== undefined && canceled !== true && blockedReason !== "csp") failed(request.url, `failed: ${errorText}`);
  });
  tab.on<{ exceptionDetails: Thrown }>("Runtime.exceptionThrown", ({ exceptionDetails: thrown }) => {
    const message = thrown.exception === undefined ? thrown.text : shownValue(thrown.exception);
    add("error", message + placeIn(site, thrown.stackTrace?.callFrames ?? [thrown]));
  });
  tab.on<{ type: string; args: readonly RemoteValue[]; stackTrace?: Thrown["stackTrace"] }>("Runtime.consoleAPICalled", ({ type, args, stackTrace }) => {
    if (type === "error" || type === "assert") add("console", args.map(shownValue).join(" ") + placeIn(site, stackTrace?.callFrames ?? []));
  });
  tab.on<{ issue: { details: { contentSecurityPolicyIssueDetails?: { blockedURL?: string; violatedDirective: string; isReportOnly: boolean } } } }>("Audits.issueAdded", ({ issue }) => {
    const details = issue.details.contentSecurityPolicyIssueDetails;
    if (details === undefined || details.isReportOnly) return;
    add("blocked", `${details.blockedURL === undefined || details.blockedURL === "" ? "Code in the page" : shown(details.blockedURL)} is blocked by ${details.violatedDirective} of the security policy (config option \`csp\`)`);
  });
  return {
    loaded: new Promise((done) => tab.on("Page.loadEventFired", () => done())),
    quiet: (ms) => open.size === 0 && performance.now() - since >= ms,
  };
}

async function lookAt(browser: Browser, site: Site, url: string, picture: string | undefined): Promise<PageLook> {
  const look: PageLook = { url, status: 0, problems: [], notes: [], waiting: [], picture: null };
  const tab = await browser.tab();
  try {
    const { loaded, quiet } = listen(tab, site, look);
    await Promise.all([
      ...["Page.enable", "Runtime.enable", "Network.enable", "Audits.enable"].map((method) => tab.send(method)),
      tab.send("Emulation.setDeviceMetricsOverride", { width: site.width, height, deviceScaleFactor: 1, mobile: false }),
      tab.send("Emulation.setFocusEmulationEnabled", { enabled: true }),
    ]);
    const { errorText } = await tab.send<{ errorText?: string }>("Page.navigate", { url: site.origin + url });
    if (errorText !== undefined) {
      look.problems.push({ kind: "status", message: `The page did not open: ${errorText}` });
      return look;
    }
    const inTime = await Promise.race([loaded.then(() => true), pause(loadLimit, false).then(() => false)]);
    if (!inTime) look.problems.push({ kind: "status", message: `The page did not finish loading in ${loadLimit / 1000} seconds` });
    await inPage(tab, scrollThrough);
    let still = await inPage(tab, unstarted);
    for (const until = performance.now() + quietLimit; performance.now() < until && !quiet(still.every(({ waits }) => waits) ? 100 : 1000); ) {
      await pause(25);
      still = await inPage(tab, unstarted);
    }
    if (look.status !== 200) look.problems.unshift({ kind: "status", message: `The server answered ${look.status}` });
    const waiting = new Set<string>();
    for (const { id, load, waits } of still) {
      const { name, file } = site.nameOf(id) ?? { name: id, file: undefined };
      if (waits) waiting.add(name);
      else {
        const message = `${name}${file === undefined ? "" : ` in ${file}`} did not start (load: ${load})`;
        if (!look.problems.some((other) => other.message === message)) look.problems.push({ kind: "not started", message });
      }
    }
    look.waiting = [...waiting];
    const wide = await inPage(tab, sticksOut);
    if (wide !== undefined) {
      const element = wide.element === "" ? "" : ` The first element that sticks out is ${wide.element}`;
      look.problems.push({ kind: "wide", message: `The page is ${wide.page} pixels wide in a window of ${site.width}.${element}` });
    }
    if (picture !== undefined) {
      await capture(tab, picture);
      look.picture = toRootPath(site.root, picture);
    }
    return look;
  } finally {
    await tab.close();
  }
}

function pagesOf(manifest: Manifest, { base, urls }: ResolvedConfig): string[] {
  return Object.entries(manifest.files)
    .filter(([path, { type, cache }]) => type.startsWith("text/html") && cache === "no-cache" && path !== manifest.notFound)
    .map(([path]) => base + (urls === "file" ? path : path.replace(/(^|\/)index\.html$/, "$1")).split("/").map(encodeURIComponent).join("/"))
    .filter((url) => redirectAt(manifest, url) === undefined)
    .sort(byCodeUnit);
}

function pictureNames(urls: readonly string[], width: number | undefined): string[] {
  const names: string[] = [];
  for (const url of urls) {
    const plain = decodeURIComponent(new URL(url, "http://localhost").pathname).replace(/^\/|\/$|\.html$/g, "").replace(/[^\p{L}\p{N}.-]+/gu, "_") || "index";
    const name = `${plain}${width === undefined ? "" : `-${width}`}`;
    names.push(`${names.includes(`${name}.png`) ? `${name}-${names.length + 1}` : name}.png`);
  }
  return names;
}

function textOf({ url, problems, notes, waiting, picture }: PageLook): string {
  const beside = [...(waiting.length === 0 ? [] : [`waiting for the visitor: ${waiting.join(", ")}`]), ...(picture === null ? [] : [picture])];
  const line = `${problems.length === 0 ? "ok" : "--"}  ${url}${beside.length === 0 ? "" : `  ${beside.join("  ")}`}`;
  if (problems.length === 0) return notes.length === 0 ? line : `${line}  note: ${notes.join("; ")}`;
  return [line, ...problems.map(({ kind, message }) => `    ${kind}: ${message}`), ...notes.map((message) => `    note: ${message}`)].join("\n");
}

const signals = ["SIGINT", "SIGTERM"] as const;

async function lookAtAll(site: Site, urls: readonly string[], pictures: readonly string[]): Promise<PageLook[]> {
  const browser = await openBrowser();
  let stopped = false;
  const stop = (): void => {
    stopped = true;
    void browser.close();
  };
  for (const signal of signals) process.once(signal, stop);
  try {
    const looks: PageLook[] = [];
    const left = [...urls.entries()];
    const worker = async (): Promise<void> => {
      for (let next = left.shift(); next !== undefined; next = left.shift()) looks[next[0]] = await lookAt(browser, site, next[1], pictures[next[0]]);
    };
    await Promise.all(Array.from({ length: Math.min(atOnce, urls.length) }, worker));
    return looks;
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
  const urls = paths.length === 0 ? pagesOf(manifest, config) : paths.map((path) => (path.startsWith("/") ? path : `/${path}`));
  const folder = join(root, "node_modules", ".cache", "statosphere-look");
  const pictures = paths.length === 0 ? [] : pictureNames(urls, flags.width).map((name) => join(folder, name));
  const server = await startStaticServer({ root: outDir, level: config.urls === "file" ? 0 : 2, port: 0, base: config.base });
  try {
    const site: Site = { root, outDir, config, origin: server.url.slice(0, -1), width: flags.width ?? 1280, nameOf: componentNames(root, config) };
    const pages = await lookAtAll(site, urls, pictures);
    const wrong = pages.filter(({ problems }) => problems.length > 0).length;
    if (flags.report === "json") io.out(JSON.stringify({ ok: wrong === 0, pages }, null, 2));
    else {
      for (const page of pages) io.out(textOf(page));
      io.out(`${pages.length} ${pages.length === 1 ? "page" : "pages"}, ${wrong === 0 ? "no problem" : `${wrong} with problems`}.`);
    }
    return wrong === 0 ? 0 : 1;
  } finally {
    await server.close();
  }
}
