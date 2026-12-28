import { existsSync, readdirSync, readFileSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { SourceMap } from "node:module";
import { dirname, join, relative, resolve } from "node:path";
import { idKey, idOf } from "../compiler/analyse/ids.ts";
import { isBehaviour, toRootPath } from "../compiler/plugin.ts";
import type { ResolvedConfig } from "../config/define.ts";
import { pageSize, sticksOut, type Unstarted, unstarted } from "../dev/browser/look.ts";
import type { Tab } from "./browser.ts";

export interface Problem {
  kind: "failed" | "status" | "error" | "console" | "request" | "blocked" | "not started" | "wide";
  message: string;
}

interface Place {
  url?: string;
  lineNumber: number;
  columnNumber: number;
}

export interface RemoteValue {
  value?: unknown;
  description?: string;
  preview?: { overflow: boolean; properties: readonly { name: string; value?: string }[] };
}

export interface Thrown {
  text: string;
  url?: string;
  lineNumber: number;
  columnNumber: number;
  exception?: RemoteValue;
  stackTrace?: { callFrames: readonly Place[] };
}

export interface Report {
  problems: Problem[];
  notes: string[];
}

export interface Site {
  root: string;
  outDir: string;
  config: ResolvedConfig;
  origin: string;
  width: number;
  nameOf(id: string): Named | undefined;
}

export interface Named {
  name: string;
  file: string;
}

export const loadLimit = 10_000;
const height = 800;
const quietLimit = 5000;
const tallest = 16_384;

export const pause = (ms: number, ref = true): Promise<void> => new Promise((done) => (ref ? setTimeout(done, ms) : setTimeout(done, ms).unref()));

export async function inPage<Result>(tab: Tab, run: () => Result | Promise<Result>): Promise<Result> {
  const { result, exceptionDetails } = await tab.send<{ result: { value: Result }; exceptionDetails?: Thrown }>("Runtime.evaluate", {
    expression: `(${run.toString()})()`,
    awaitPromise: true,
    returnByValue: true,
  });
  if (exceptionDetails !== undefined) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
  return result.value;
}

export function shownValue({ value, description, preview }: RemoteValue): string {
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

export function componentNames(root: string, config: ResolvedConfig): (id: string) => Named | undefined {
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

export async function capture(tab: Tab, file: string): Promise<void> {
  const { width, height: whole } = await inPage(tab, pageSize);
  const { data } = await tab.send<{ data: string }>("Page.captureScreenshot", {
    format: "png",
    captureBeyondViewport: true,
    clip: { x: 0, y: 0, width, height: Math.min(whole, tallest), scale: 1 },
  });
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, Buffer.from(data, "base64"));
}

export function addTo({ problems }: Report, kind: Problem["kind"], message: string): void {
  if (!problems.some((other) => other.kind === kind && other.message === message)) problems.push({ kind, message });
}

export interface Seen {
  page(url: string, status: number): void;
  script?(url: string): void;
  answered?(id: string): boolean;
}

export interface Watch {
  loaded: Promise<void>;
  quiet(ms: number): boolean;
  busy(since: number): boolean;
}

export const shownAddress = ({ origin }: Site, url: string): string => (url.startsWith(`${origin}/`) ? url.slice(origin.length) : url);

export function listen(tab: Tab, site: Site, report: Report, seen: Seen): Watch {
  const add = (kind: Problem["kind"], message: string): void => addTo(report, kind, message);
  const note = (message: string): void => {
    if (!report.notes.includes(message)) report.notes.push(message);
  };
  const shown = (url: string): string => shownAddress(site, url);
  const failed = (url: string, how: string): void => (url.startsWith(`${site.origin}/`) ? add("request", `${shown(url)} ${how}`) : note(`${url} ${how}`));
  const requests = new Map<string, { url: string; page: boolean }>();
  const open = new Map<string, number>();
  let since = performance.now();
  const closed = (id: string): void => {
    open.delete(id);
    since = performance.now();
  };

  tab.on<{ requestId: string; loaderId: string; frameId?: string; type?: string; request: { url: string } }>("Network.requestWillBeSent", ({ requestId, loaderId, frameId, type, request }) => {
    requests.set(requestId, { url: request.url, page: requestId === loaderId && frameId === tab.frame });
    since = performance.now();
    // A stream or a playing video never ends.
    if (type !== "Media" && type !== "EventSource") open.set(requestId, since);
    if (type === "Script" || /\.m?js$/.test(new URL(request.url).pathname)) seen.script?.(request.url);
  });
  tab.on<{ requestId: string; response: { status: number } }>("Network.responseReceived", ({ requestId, response: { status } }) => {
    const request = requests.get(requestId);
    if (seen.answered?.(requestId) === true) return;
    if (request?.page === true) seen.page(request.url, status);
    // The browser asks for this one by itself on a site that names no icon.
    else if (request !== undefined && status >= 400 && request.url !== `${site.origin}/favicon.ico`) failed(request.url, `answered ${status}`);
  });
  tab.on<{ requestId: string }>("Network.loadingFinished", ({ requestId }) => closed(requestId));
  tab.on<{ requestId: string; errorText: string; canceled?: boolean; blockedReason?: string }>("Network.loadingFailed", ({ requestId, errorText, canceled, blockedReason }) => {
    closed(requestId);
    const request = requests.get(requestId);
    if (request !== undefined && seen.answered?.(requestId) !== true && canceled !== true && blockedReason !== "csp") failed(request.url, `failed: ${errorText}`);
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
  tab.on<{ type: string; message: string; defaultPrompt?: string }>("Page.javascriptDialogOpening", ({ type, message, defaultPrompt }) => {
    if (type !== "beforeunload") note(`${type} "${message}" was ${type === "alert" ? "closed" : "answered with OK"}`);
    void tab.send("Page.handleJavaScriptDialog", { accept: true, promptText: defaultPrompt ?? "" }).catch(() => {});
  });
  return {
    loaded: new Promise((done) => tab.on("Page.loadEventFired", () => done())),
    quiet: (ms) => open.size === 0 && performance.now() - since >= ms,
    busy: (from) => [...open.values()].some((started) => started >= from),
  };
}


export async function prepare(tab: Tab, width: number): Promise<void> {
  await Promise.all([
    ...["Page.enable", "Runtime.enable", "Network.enable", "Audits.enable"].map((method) => tab.send(method)),
    tab.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false }),
    tab.send("Emulation.setFocusEmulationEnabled", { enabled: true }),
  ]);
}

export async function untilStarted(tab: Tab, { quiet }: Watch, waits: (component: Unstarted) => boolean): Promise<Unstarted[]> {
  let still = await inPage(tab, unstarted);
  for (const until = performance.now() + quietLimit; performance.now() < until && !quiet(still.every(waits) ? 100 : 1000); ) {
    await pause(25);
    still = await inPage(tab, unstarted);
  }
  return still;
}

export function reportUnstarted(site: Site, report: Report, still: readonly Unstarted[], waits: (component: Unstarted) => boolean): string[] {
  const waiting = new Set<string>();
  for (const component of still) {
    const { name, file } = site.nameOf(component.id) ?? { name: component.id, file: undefined };
    if (waits(component)) waiting.add(name);
    else addTo(report, "not started", `${name}${file === undefined ? "" : ` in ${file}`} did not start (load: ${component.load})`);
  }
  return [...waiting];
}

export async function reportWide(tab: Tab, width: number, report: Report, page = "The page"): Promise<void> {
  const wide = await inPage(tab, sticksOut);
  if (wide === undefined) return;
  const element = wide.element === "" ? "" : ` The first element that sticks out is ${wide.element}`;
  addTo(report, "wide", `${page} is ${wide.page} pixels wide in a window of ${width}.${element}`);
}
