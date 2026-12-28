import { existsSync } from "node:fs";
import { relative, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { toRootPath } from "../compiler/plugin.ts";
import { address, aim, call, labelOf, meet, setField, shown, startsAround, store, takeFocus, textOfPage, type Unstarted } from "../dev/browser/look.ts";
import type { Visitor as Browsing, Browser, Tab } from "./browser.ts";
import { addTo, capture, inPage, listen, loadLimit, pause, prepare, type Report, type RemoteValue, reportUnstarted, reportWide, type Site, shownAddress, shownValue, type Thrown, untilStarted } from "./inspect.ts";
import { chordOf, type Key, keyOf, modifiers } from "./keys.ts";
import type { VisitAnswer, VisitOptions, Visitor, VisitPage, VisitTarget } from "./visitor.ts";

type Run = (visitor: Visitor) => unknown;

export interface Visit {
  name: string;
  run: Run;
  file: string;
  shownFile: string;
}

export interface VisitReport extends Report {
  name: string;
  pictures: string[];
}

interface Answer {
  start: string;
  status: number;
  body: string;
  type: string;
}

interface AxNode {
  nodeId: string;
  childIds?: readonly string[];
  ignored: boolean;
  role?: { value: string };
  name?: { value: string };
  properties?: readonly { name: string; value: { value?: unknown } }[];
  backendDOMNodeId?: number;
}

interface Found {
  id: string;
  tag: string;
  visible: boolean;
  disabled: boolean;
}

interface Reach {
  enabled?: boolean;
  pointed?: boolean;
}

interface Reached {
  id: string;
  x: number;
  y: number;
}

type Problem = () => string | Promise<string>;

const actionLimit = 5000;
const visitLimit = 60_000;
const listed = 40;
const group = "visit";

// Chromium has names of its own for the roles of these controls.
const roleNames: Readonly<Record<string, string>> = { DisclosureTriangle: "button", Date: "textbox", DateTime: "textbox", InputTime: "textbox", ColorWell: "textbox" };
const operated = new Set(
  "button link textbox searchbox combobox listbox checkbox radio switch slider spinbutton tab menuitem menuitemcheckbox menuitemradio option treeitem".split(" "),
);

const plain = (text: string): string => text.replace(/\s+/g, " ").trim();
const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));
const isGone = (error: unknown): boolean => /context (?:was destroyed|with specified id)|Cannot find context|navigated or closed|No node|Could not find (?:node|object)|does not belong to the document/i.test(messageOf(error));

export async function readVisits(cwd: string, name: string, wanted: readonly string[]): Promise<Visit[]> {
  const file = resolve(cwd, name);
  if (!existsSync(file)) throw new Error(`There is no file ${name} in ${cwd}.`);
  const url = pathToFileURL(file).href;
  let module: Record<string, unknown>;
  try {
    module = (await import(url)) as Record<string, unknown>;
  } catch (error) {
    const stack = error instanceof Error ? (error.stack ?? "") : "";
    const line = stack.split("\n").map((text) => /(?:file:\/\/)?\/.*?([^/]+):(\d+)/.exec(text)).find((match) => match !== null);
    throw new Error(`${name} did not load: ${messageOf(error)}${line === undefined || line === null ? "" : ` (${line[1]}:${line[2]})`}`);
  }
  const visits = Object.entries(module)
    .filter((entry): entry is [string, Run] => typeof entry[1] === "function")
    .map(([each, run]): Visit => ({ name: each, run, file: url, shownFile: relative(cwd, file).replaceAll("\\", "/") }));
  if (visits.length === 0) throw new Error(`${name} exports no function. Each exported function is a visit: export async function menu({ open }) { ... }`);
  if (wanted.length === 0) return visits;
  return [...new Set(wanted)].map((each) => {
    const visit = visits.find((one) => one.name === each);
    if (visit === undefined) throw new Error(`There is no visit "${each}" in ${name}. Visits: ${visits.map((one) => one.name).join(", ")}.`);
    return visit;
  });
}

const placeIn = ({ file, shownFile }: Visit, error: unknown): string => {
  const at = error instanceof Error ? (error.stack ?? "").split(file)[1] : undefined;
  const line = at === undefined ? undefined : /^(?:\?[^:]*)?:(\d+)/.exec(at)?.[1];
  return line === undefined ? "" : ` (${shownFile}:${line})`;
};

async function onElement<Args extends unknown[], Result>(tab: Tab, objectId: string, fn: (element: never, ...args: Args) => Result, ...args: Args): Promise<Awaited<Result>> {
  const { result, exceptionDetails } = await tab.send<{ result: { value: Awaited<Result> }; exceptionDetails?: Thrown }>("Runtime.callFunctionOn", {
    functionDeclaration: fn.toString(),
    objectId,
    arguments: [{ objectId }, ...args.map((value) => ({ value }))],
    returnByValue: true,
    awaitPromise: true,
  });
  if (exceptionDetails !== undefined) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
  return result.value;
}

async function handlesOf(tab: Tab, expression: string): Promise<string[]> {
  const { result, exceptionDetails } = await tab.send<{ result: RemoteValue & { objectId?: string }; exceptionDetails?: Thrown }>("Runtime.evaluate", { expression, objectGroup: group });
  if (exceptionDetails !== undefined || result.objectId === undefined) throw new Error(shownValue(exceptionDetails?.exception ?? result));
  const { result: properties } = await tab.send<{ result: readonly { name: string; value?: { objectId?: string } }[] }>("Runtime.getProperties", { objectId: result.objectId, ownProperties: true });
  return properties.flatMap(({ name, value }) => (/^\d+$/.test(name) && value?.objectId !== undefined ? [value.objectId] : []));
}

function inOrder(nodes: readonly AxNode[]): AxNode[] {
  const byId = new Map(nodes.map((node) => [node.nodeId, node]));
  const ordered: AxNode[] = [];
  const left = nodes.slice(0, 1);
  for (let node = left.pop(); node !== undefined; node = left.pop()) {
    ordered.push(node);
    left.push(...(node.childIds ?? []).flatMap((id) => byId.get(id) ?? []).reverse());
  }
  return ordered;
}

const roleOf = ({ role }: AxNode): string => roleNames[role?.value ?? ""] ?? role?.value ?? "";
const nameOf = ({ name }: AxNode): string => plain(name?.value ?? "");
const isFocusable = ({ role, properties }: AxNode): boolean => role?.value !== "RootWebArea" && properties?.some(({ name, value }) => name === "focusable" && value.value === true) === true;

async function foundOf(tab: Tab, id: string): Promise<Found & { inner: boolean }> {
  return { id, ...(await onElement(tab, id, meet)) };
}

async function elementsOf(tab: Tab, nodes: readonly AxNode[]): Promise<(Found & { node: AxNode })[]> {
  const found = await Promise.all(
    nodes.map(async (node) => {
      const { object } = await tab.send<{ object: { objectId: string } }>("DOM.resolveNode", { backendNodeId: node.backendDOMNodeId, objectGroup: group });
      return { node, ...(await foundOf(tab, object.objectId)) };
    }),
  );
  return found.filter(({ inner }) => !inner);
}

const treeOf = async (tab: Tab): Promise<AxNode[]> => {
  const { nodes } = await tab.send<{ nodes: AxNode[] }>("Accessibility.getFullAXTree");
  return inOrder(nodes).filter(({ ignored, backendDOMNodeId }) => !ignored && backendDOMNodeId !== undefined);
};

async function named(tab: Tab, { name, role }: { name: string; role?: string }): Promise<Found[]> {
  const same = (await treeOf(tab)).filter((node) => nameOf(node) === plain(name) && (role === undefined || roleOf(node) === role));
  if (role !== undefined) return elementsOf(tab, same);
  const controls = same.filter((node) => operated.has(roleOf(node)));
  return elementsOf(tab, controls.length > 0 ? controls : same.filter(isFocusable));
}

async function namesOn(tab: Tab): Promise<string> {
  const nodes = (await treeOf(tab)).filter((node) => (operated.has(roleOf(node)) || isFocusable(node)) && nameOf(node) !== "");
  const names = [...new Set((await elementsOf(tab, nodes)).filter(({ visible }) => visible).map(({ node }) => `${roleOf(node)} "${nameOf(node)}"`))];
  if (names.length === 0) return "The page has no such element with a name.";
  return `The page has: ${names.slice(0, listed).join(", ")}${names.length > listed ? ` and ${names.length - listed} more` : ""}.`;
}

async function isHidden(tab: Tab, name: string): Promise<boolean> {
  const { result } = await tab.send<{ result: { objectId: string } }>("Runtime.evaluate", { expression: "document", objectGroup: group });
  const { nodes } = await tab.send<{ nodes: AxNode[] }>("Accessibility.queryAXTree", { objectId: result.objectId, accessibleName: name });
  return nodes.some((node) => operated.has(roleOf(node)));
}

const tags = (found: readonly Found[]): string => found.slice(0, 10).map(({ tag }) => tag).join(", ") + (found.length > 10 ? ` and ${found.length - 10} more` : "");

const textIn = (error: { exception?: RemoteValue; text: string }): string => (error.exception === undefined ? error.text : shownValue(error.exception));

async function runIn<Result>(tab: Tab, action: string, fn: unknown, args: readonly unknown[]): Promise<{ value: Result; element: boolean }> {
  if (typeof fn !== "function") throw new Error(`${action} takes a function, such as ${action}(() => document.title).`);
  const { result, exceptionDetails } = await tab.send<{ result: { value: { value: Result; element?: boolean } }; exceptionDetails?: Thrown }>("Runtime.evaluate", {
    expression: `(${call.toString()})(${fn.toString()}, ${JSON.stringify(args)})`,
    awaitPromise: true,
    returnByValue: true,
    userGesture: true,
  });
  if (exceptionDetails !== undefined) {
    const message = textIn(exceptionDetails);
    throw new Error(`${action}: ${message}${/is not defined$/.test(message) ? `. The function runs in the page and sees nothing of the module around it: give it what it needs, as in ${action}((n) => n + 1, n)` : ""}`);
  }
  return { value: result.value.value, element: result.value.element === true };
}

const blankPath = "/stato-look-storage";

interface VisitState {
  visit: Visit;
  site: Site;
  report: VisitReport;
  answers: Answer[];
  pictureOf(name: string): string;
  acting<Args extends unknown[], Result>(name: string, act: (...args: Args) => Promise<Result>): (...args: Args) => Promise<Result>;
}

interface OpenedPage {
  page: VisitPage;
  intercept(): Promise<void>;
  inspect(): Promise<void>;
}

const waits = (component: Unstarted): boolean => component.waits || component.load === "visible";

const addressOf = (site: Site, path: string): string => site.origin + (path.startsWith("/") ? path : `/${path}`);

function textsIn(option: "storage" | "session", values: Readonly<Record<string, string>> = {}): Readonly<Record<string, string>> {
  const wrong = Object.keys(values).find((key) => typeof values[key] !== "string");
  if (wrong !== undefined) throw new Error(`open: ${option} takes texts, and "${wrong}" is none. Write JSON.stringify(...).`);
  return values;
}

async function openTab(browsing: Browsing, state: VisitState, { width = state.site.width, script = true, dark = false, storage, session }: VisitOptions): Promise<OpenedPage & { go(path: string): Promise<void> }> {
  const { visit, site, report, answers, pictureOf, acting } = state;
  const texts = { local: textsIn("storage", storage), session: textsIn("session", session) };
  const tab = await browsing.tab();
  const answered = new Set<string>();
  const requested = new Set<string>();
  let seeding = false;
  let loading = false;
  let fresh = false;
  let moves = 0;
  let onMove = (): void => {};
  let mouse = { x: 0, y: 0 };

  const intercept = async (): Promise<void> => {
    const patterns = answers.map(({ start }) => ({ urlPattern: `${start.replace(/[\\*?]/g, "\\$&")}*` }));
    await tab.send("Fetch.enable", { patterns: seeding ? [{ urlPattern: "*" }] : patterns });
  };
  const respond = async (requestId: string, status: number, type: string, body: string, headers: Readonly<Record<string, string>> = {}): Promise<unknown> =>
    tab.send("Fetch.fulfillRequest", {
      requestId,
      responseCode: status,
      responseHeaders: Object.entries({ "content-type": type, "cache-control": "no-store", ...headers }).map(([name, value]) => ({ name, value })),
      body: Buffer.from(status === 204 || status === 304 ? "" : body).toString("base64"),
    });
  tab.on<{ requestId: string; networkId?: string; request: { url: string; method: string; headers: Readonly<Record<string, string>> } }>("Fetch.requestPaused", ({ requestId, networkId, request }) => {
    const reply = async (): Promise<unknown> => {
      if (seeding) return respond(requestId, 200, "text/html", "");
      const answer = answers.findLast(({ start }) => request.url.startsWith(start));
      if (answer === undefined) return tab.send("Fetch.continueRequest", { requestId });
      if (networkId !== undefined) answered.add(networkId);
      const header = (name: string): string | undefined => Object.entries(request.headers).find(([key]) => key.toLowerCase() === name)?.[1];
      const cors = { "access-control-allow-origin": header("origin") ?? site.origin, "access-control-allow-credentials": "true", "access-control-expose-headers": "content-type" };
      const method = header("access-control-request-method");
      if (answer.status === 0) return tab.send("Fetch.failRequest", { requestId, errorReason: "ConnectionFailed" });
      if (request.method === "OPTIONS" && method !== undefined) {
        return respond(requestId, 204, answer.type, "", { ...cors, "access-control-allow-methods": method, "access-control-allow-headers": header("access-control-request-headers") ?? "" });
      }
      return respond(requestId, answer.status, answer.type, answer.body, cors);
    };
    // The request may be gone with its page.
    reply().catch(() => {});
  });

  if (Object.keys(texts.local).length + Object.keys(texts.session).length > 0) {
    seeding = true;
    await intercept();
    const loaded = new Promise<void>((done) => tab.on("Page.loadEventFired", () => done()));
    await tab.send("Page.enable");
    await tab.send("Page.navigate", { url: site.origin + blankPath });
    await loaded;
    await runIn(tab, "open", store, [texts.local, texts.session]);
    await tab.send("Page.resetNavigationHistory");
    seeding = false;
    await tab.send("Fetch.disable");
  }

  const watch = listen(tab, site, report, {
    page: (url, status) => {
      if (url.startsWith(`${site.origin}/`) && status !== 200) addTo(report, "status", `The server answered ${status} for ${shownAddress(site, url)}`);
    },
    script: (url) => void requested.add(shownAddress(site, url)),
    answered: (id) => answered.has(id),
  });
  const ofPage = (event: string, listener: () => void): void => tab.on<{ frameId?: string; frame?: { id: string } }>(event, ({ frameId, frame }) => void ((frameId ?? frame?.id) === tab.frame && listener()));
  ofPage("Page.frameStartedLoading", () => {
    loading = true;
  });
  ofPage("Page.frameStoppedLoading", () => {
    loading = false;
  });
  const moved = (): void => {
    moves += 1;
    onMove();
  };
  ofPage("Page.navigatedWithinDocument", moved);
  ofPage("Page.frameNavigated", () => {
    fresh = true;
    moved();
  });
  await prepare(tab, width);
  await tab.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: dark ? "dark" : "light" }] });
  if (!script) await tab.send("Emulation.setScriptExecutionDisabled", { value: true });
  if (answers.length > 0) await intercept();

  // A page that is left may never answer, so a move of the page ends the wait too.
  const unlessMoved = async <Result>(ask: () => Promise<Result>): Promise<Result | undefined> => {
    const move = new Promise<undefined>((done) => {
      onMove = () => done(undefined);
    });
    try {
      return await Promise.race([ask(), move]);
    } catch (error) {
      if (isGone(error)) return undefined;
      throw error;
    }
  };
  const inspect = async (): Promise<void> => {
    const url = await inPage(tab, address);
    if (!url.startsWith(`${site.origin}/`)) return;
    if (script) reportUnstarted(site, report, await untilStarted(tab, watch, waits), waits);
    await reportWide(tab, width, report, `The page ${new URL(url).pathname}`);
  };
  const settle = async (from: number): Promise<void> => {
    for (;;) {
      if (loading) {
        for (const until = performance.now() + loadLimit; loading && performance.now() < until; ) await pause(10);
        if (loading) {
          loading = false;
          addTo(report, "status", `The page did not finish loading in ${loadLimit / 1000} seconds`);
        }
      }
      if (fresh) {
        fresh = false;
        await unlessMoved(async () => {
          await inspect();
          return true;
        });
        continue;
      }
      const drawn = await unlessMoved(async () => {
        if (script) await inPage(tab, shown);
        else await pause(50);
        return true;
      });
      if (drawn === true && !loading && !fresh && (!watch.busy(from) || performance.now() - from > actionLimit)) return;
      await pause(10);
    }
  };
  const acted = async <Result>(act: () => Promise<Result>): Promise<Result> => {
    const from = performance.now();
    try {
      const result = await act();
      await settle(from);
      return result;
    } finally {
      void tab.send("Runtime.releaseObjectGroup", { objectGroup: group }).catch(() => {});
    }
  };

  const search = async (target: VisitTarget): Promise<{ found: Found[]; said: string; none: Problem }> => {
    if (typeof target === "object" && target !== null && "css" in target) {
      const { css } = target;
      const found = await Promise.all((await handlesOf(tab, `[...document.querySelectorAll(${JSON.stringify(css)})]`)).map((id) => foundOf(tab, id)));
      return { found, said: css, none: () => `no element matches ${css}` };
    }
    const wanted = typeof target === "string" ? { name: target } : target;
    if (typeof wanted?.name !== "string") throw new Error('a target is a name, { name, role } or { css }');
    const said = `"${wanted.name}"`;
    const none = async (): Promise<string> =>
      `nothing a visitor can operate is named ${said}${wanted.role === undefined ? "" : ` with the role ${wanted.role}`}${(await isHidden(tab, wanted.name)) ? ", except what is hidden" : ""}. ${await namesOn(tab)}`;
    return { found: await named(tab, wanted), said, none };
  };

  const started = async (id: string, touched: boolean): Promise<boolean> => {
    if (!script || !(await onElement(tab, id, startsAround, touched))) return false;
    for (const until = performance.now() + actionLimit; performance.now() < until && !watch.quiet(1000); ) {
      await pause(20);
      if (!(await onElement(tab, id, startsAround, touched))) break;
    }
    return true;
  };

  const quadsOf = async (objectId: string): Promise<number[][]> => {
    try {
      return (await tab.send<{ quads: number[][] }>("DOM.getContentQuads", { objectId })).quads;
    } catch (error) {
      if (isGone(error)) throw error;
      return [];
    }
  };
  const pointOn = async (id: string): Promise<{ x: number; y: number; cover?: string } | undefined> => {
    await tab.send("DOM.scrollIntoViewIfNeeded", { objectId: id }).catch(() => {});
    let quads = await quadsOf(id);
    for (let tries = 0; tries < 50; tries += 1) {
      await pause(20);
      const next = await quadsOf(id);
      if (JSON.stringify(next) === JSON.stringify(quads)) break;
      quads = next;
    }
    const point = await onElement(tab, id, aim, quads);
    return point ?? undefined;
  };

  const reach = async (action: string, target: VisitTarget, { enabled = false, pointed = false }: Reach): Promise<Reached> => {
    const attempt = async (): Promise<Reached | Problem> => {
      const { found, said, none } = await search(target);
      const seen = found.filter(({ visible }) => visible);
      const [one] = seen;
      if (one === undefined) return found.length === 0 ? none : () => `${said} is on the page and not visible: ${tags(found)}`;
      if (seen.length > 1) {
        const how = said.startsWith('"') ? "Narrow it with { name, role }, or use { css }" : "Narrow the selector";
        return () => `${seen.length} elements ${said.startsWith('"') ? "are named" : "match"} ${said}: ${tags(seen)}. ${how}`;
      }
      if (enabled && one.disabled) return () => `${said} is disabled: ${one.tag}`;
      if (!pointed) {
        await tab.send("DOM.scrollIntoViewIfNeeded", { objectId: one.id }).catch(() => {});
        await started(one.id, false);
        return { id: one.id, x: 0, y: 0 };
      }
      let point = await pointOn(one.id);
      if (await started(one.id, false)) point = await pointOn(one.id);
      if (point === undefined || point.cover !== undefined) {
        const [label] = await labelsOf(one.id);
        const beside = label === undefined ? undefined : await pointOn(label);
        if (beside !== undefined && beside.cover === undefined) return { id: one.id, x: beside.x, y: beside.y };
        const cover = point?.cover;
        return () => (cover === undefined ? `${said} cannot be scrolled into view: ${one.tag}` : `${said} is covered by ${cover}`);
      }
      return { id: one.id, x: point.x, y: point.y };
    };
    const until = performance.now() + actionLimit;
    for (;;) {
      let result: Reached | Problem;
      try {
        result = await attempt();
      } catch (error) {
        if (!isGone(error)) throw new Error(`${action}: ${messageOf(error)}`);
        result = () => "the page changed all the time";
      }
      if (typeof result === "object") return result;
      if (performance.now() > until) throw new Error(`${action}: ${await result()}`);
      await pause(50);
    }
  };
  const labelsOf = async (objectId: string): Promise<string[]> => {
    const { result } = await tab.send<{ result: { objectId?: string } }>("Runtime.callFunctionOn", { functionDeclaration: labelOf.toString(), objectId, arguments: [{ objectId }], objectGroup: group });
    return result.objectId === undefined ? [] : [result.objectId];
  };

  const pointAt = async (action: string, target: VisitTarget, enabled: boolean): Promise<void> => {
    const move = async (): Promise<string> => {
      const { id, x, y } = await reach(action, target, { enabled, pointed: true });
      mouse = { x, y };
      await tab.send("Input.dispatchMouseEvent", { type: "mouseMoved", ...mouse });
      return id;
    };
    if (await started(await move(), true)) await move();
  };
  const focused = async (action: string, target: VisitTarget): Promise<string> => {
    const { id } = await reach(action, target, { enabled: true });
    if (!(await onElement(tab, id, takeFocus))) throw new Error(`${action}: ${typeof target === "string" ? `"${target}"` : JSON.stringify(target)} cannot have the focus`);
    await started(id, true);
    return id;
  };
  const stroke = async (type: "keyDown" | "keyUp", { text, ...key }: Key, held: number): Promise<unknown> => {
    const typed = type === "keyDown" && text !== undefined && (held & ~modifiers.Shift) === 0;
    return tab.send("Input.dispatchKeyEvent", { type: type === "keyDown" && !typed ? "rawKeyDown" : type, ...key, modifiers: held, ...(typed ? { text } : {}) });
  };
  const load = async (method: string, params: Readonly<Record<string, unknown>>, path = ""): Promise<void> => {
    const before = moves;
    const { errorText } = await tab.send<{ errorText?: string }>(method, params);
    if (errorText !== undefined) throw new Error(`The page ${path} did not open: ${errorText}`);
    for (const until = performance.now() + loadLimit; moves === before && performance.now() < until; ) await pause(5);
  };
  const go = (path: string): Promise<void> => acted(() => load("Page.navigate", { url: addressOf(site, path) }, path));

  const page: VisitPage = {
    click: acting("click", (target) =>
      acted(async () => {
        await pointAt("click", target, true);
        for (const type of ["mousePressed", "mouseReleased"]) await tab.send("Input.dispatchMouseEvent", { type, ...mouse, button: "left", buttons: type === "mousePressed" ? 1 : 0, clickCount: 1 });
      }),
    ),
    hover: acting("hover", (target) => acted(() => pointAt("hover", target, false))),
    focus: acting("focus", (target) => acted(async () => void (await focused("focus", target)))),
    fill: acting("fill", (target, value) =>
      acted(async () => {
        const text = String(value);
        const id = await focused("fill", target);
        const how = await onElement(tab, id, setField, text);
        if (typeof how === "object") throw new Error(`fill: ${typeof target === "string" ? `"${target}"` : JSON.stringify(target)} ${how.problem}.`);
        if (how === "done") return;
        if (text !== "") await tab.send("Input.insertText", { text });
        else for (const type of ["keyDown", "keyUp"] as const) await stroke(type, { key: "Delete", code: "Delete", windowsVirtualKeyCode: 46 }, 0);
      }),
    ),
    press: acting("press", (chord) =>
      acted(async () => {
        const { held, key } = chordOf(chord);
        let bits = 0;
        for (const name of held) {
          bits |= modifiers[name];
          await stroke("keyDown", keyOf(name) as Key, bits);
        }
        for (const type of ["keyDown", "keyUp"] as const) await stroke(type, key, bits);
        for (const name of held.toReversed()) {
          bits &= ~modifiers[name];
          await stroke("keyUp", keyOf(name) as Key, bits);
        }
      }),
    ),
    type: acting("type", (text) =>
      acted(async () => {
        for (const character of text.replaceAll("\r\n", "\n")) {
          const key = keyOf(character === "\n" ? "Enter" : character === "\t" ? "Tab" : character);
          if (key === undefined || key.code === "") await tab.send("Input.insertText", { text: character });
          else for (const type of ["keyDown", "keyUp"] as const) await stroke(type, key, 0);
        }
      }),
    ),
    text: acting("text", async (css) => {
      if (css === undefined) return runIn<string>(tab, "text", textOfPage, [null]).then(({ value }) => value);
      for (const until = performance.now() + actionLimit; ; await pause(50)) {
        const { found } = await search({ css }).catch((error: unknown) => {
          if (isGone(error)) return { found: [] };
          throw new Error(`text: ${messageOf(error)}`);
        });
        const visible = found.filter((one) => one.visible);
        const [one, other] = visible.length > 0 ? visible : found;
        if (one !== undefined && other === undefined) return onElement(tab, one.id, textOfPage);
        if (performance.now() > until) throw new Error(one === undefined ? `text: no element matches ${css}` : `text: ${found.length} elements match ${css}: ${tags(found)}. Narrow the selector`);
      }
    }),
    run: acting("run", (fn: unknown, ...args: unknown[]) =>
      acted(async () => {
        const { value, element } = await runIn(tab, "run", fn, args).catch((error: unknown) => {
          throw isGone(error) ? new Error("run: the page was left before the function ended") : error;
        });
        if (element) throw new Error("run: the function returns an element, which cannot leave the page. Return its text or an attribute");
        return value;
      }),
    ) as VisitPage["run"],
    until: acting("until", async (fn: unknown, ...args: unknown[]) => {
      let last: string | undefined;
      const from = performance.now();
      const late = Symbol();
      while (performance.now() - from < actionLimit) {
        try {
          const got = await Promise.race([runIn(tab, "until", fn, args), pause(actionLimit - (performance.now() - from), false).then(() => late)]);
          if (typeof got === "symbol") {
            last ??= "running";
            break;
          }
          if (got.element || got.value) {
            await settle(performance.now());
            return got.value;
          }
          last = JSON.stringify(got.value) ?? "undefined";
        } catch (error) {
          if (typeof fn !== "function" || /is not defined/.test(messageOf(error))) throw error;
          last = isGone(error) ? "loading" : messageOf(error).replace(/^until: /, "");
        }
        await pause(50);
      }
      throw new Error(`until: still ${last} after ${actionLimit / 1000} seconds: ${plain(String(fn)).slice(0, 200)}`);
    }) as VisitPage["until"],
    go: acting("go", go),
    reload: acting("reload", () => acted(() => load("Page.reload", {}))),
    back: acting("back", () =>
      acted(async () => {
        const { currentIndex, entries } = await tab.send<{ currentIndex: number; entries: readonly { id: number }[] }>("Page.getNavigationHistory");
        const entry = entries[currentIndex - 1];
        if (entry === undefined || currentIndex <= 1) throw new Error("back: there is no page to go back to");
        await load("Page.navigateToHistoryEntry", { entryId: entry.id });
      }),
    ),
    scripts: () => [...requested],
    picture: acting("picture", async (name) => {
      const file = pictureOf(name === undefined ? visit.name : `${visit.name}-${name}`);
      await capture(tab, file);
      const path = toRootPath(site.root, file);
      report.pictures.push(path);
      return path;
    }),
  };
  return { page, intercept, inspect, go };
}

function answerOf(site: Site, url: string, { status = 200, body = "", type = "application/json" }: VisitAnswer = {}): Answer {
  if (status !== 0 && !(Number.isInteger(status) && status >= 200 && status <= 599)) throw new Error(`answer: a status is 0 or from 200 to 599, got ${status}.`);
  return { start: new URL(url, site.origin).href, status, type, body: typeof body === "string" ? body : JSON.stringify(body) };
}

export interface Visits {
  run(browser: Browser, visit: Visit): Promise<VisitReport>;
  end(): void;
}

export function startVisits(site: Site, pictureOf: (name: string) => string): Visits {
  const owners = new WeakMap<Promise<unknown>, (reason: unknown) => void>();
  const strays: unknown[] = [];
  const unhandled = (reason: unknown, promise: Promise<unknown>): void => {
    const owner = owners.get(promise);
    if (owner === undefined) strays.push(reason);
    else owner(reason);
  };
  process.on("unhandledRejection", unhandled);
  return {
    run: (browser, visit) => runVisit(browser, site, visit, pictureOf, owners),
    end: () => {
      process.off("unhandledRejection", unhandled);
      if (strays.length > 0) throw new Error(`A promise of a visit was rejected and nothing waited for it: ${strays.map((reason) => (reason instanceof Error ? (reason.stack ?? reason.message).split("\n").slice(0, 2).join("\n") : String(reason))).join("\n")}`);
    },
  };
}

async function runVisit(browser: Browser, site: Site, visit: Visit, pictureOf: (name: string) => string, owners: WeakMap<Promise<unknown>, (reason: unknown) => void>): Promise<VisitReport> {
  const report: VisitReport = { name: visit.name, problems: [], notes: [], pictures: [] };
  let ended = false;
  const failed = (message: string): void => {
    if (ended) return;
    if (!report.problems.some((problem) => problem.message === message)) report.problems.unshift({ kind: "failed", message });
  };
  const thrown = (error: unknown): void => failed(`${messageOf(error)}${placeIn(visit, error)}`);
  const opened: OpenedPage[] = [];
  const answers: Answer[] = [];
  const running = new Set<{ name: string; promise?: Promise<unknown> }>();

  const acting: VisitState["acting"] =
    (name, act) =>
    (...args) => {
      const entry: { name: string; promise?: Promise<unknown> } = { name };
      const go = async () => {
        running.add(entry);
        try {
          return await act(...args);
        } finally {
          running.delete(entry);
        }
      };
      const promise = go();
      entry.promise = promise;
      owners.set(promise, thrown);
      return promise;
    };
  const browsing = await browser.visitor();
  const state: VisitState = { visit, site, report, answers, pictureOf, acting };
  const visitor: Visitor = {
    open: acting("open", async (path, options = {}) => {
      const { go, ...page } = await openTab(browsing, state, options);
      opened.push(page);
      await go(path);
      return page.page;
    }),
    answer: acting("answer", async (url, answer) => {
      answers.push(answerOf(site, url, answer));
      await Promise.all(opened.map(({ intercept }) => intercept()));
    }),
  };
  const visited = async (): Promise<boolean> => {
    try {
      await visit.run(visitor);
    } catch (error) {
      thrown(error);
    }
    for (const { name, promise } of [...running]) {
      await promise?.catch(() => {});
      failed(`${name} was not awaited. Write await before it.`);
    }
    for (const { inspect } of opened) await inspect().catch((error: unknown) => void (isGone(error) || thrown(error)));
    return true;
  };
  try {
    const inTime = await Promise.race([visited(), pause(visitLimit, false).then(() => false)]);
    if (!inTime) {
      failed(`The visit did not end in ${visitLimit / 1000} seconds${running.size === 0 ? "" : `. It waits for ${[...running].map(({ name }) => name).join(", ")}`}`);
    }
    return report;
  } finally {
    ended = true;
    await browsing.close();
  }
}
