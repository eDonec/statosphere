import { forgetReports } from "./checks.ts";
import { type ShownError, showErrors, showLabels } from "./overlay.ts";
import { createPatcher, Lost } from "./patch.ts";
import { $instance, install, type Recorder, startRecorded } from "./record.ts";
import { createRoots, reachOf, rootAround, rootsIn, type Running } from "./roots.ts";

export { $find, $freeze, $keys, $loop, $same, $shown, $signal } from "./checks.ts";
export { $instance } from "./record.ts";

type Attach = (root: Element) => unknown;

interface PageInfo {
  server: string;
  version: number;
  html: string;
  components: Readonly<Record<string, { url: string; code: string; eager: boolean }>>;
  load?: { visibleMargin: string; idleTimeout: number };
  errors: readonly ShownError[];
  explain?: Readonly<Record<string, { name: string; file: string; bytes: number; gzip: number; budget: number; captures: readonly string[] }>>;
}

interface Instance extends Running {
  id: string;
  code: string;
  record: Recorder;
}

interface Attacher {
  url: string;
  code: string;
  attach: Attach | undefined;
}

install(globalThis as unknown as Record<string, unknown>);

const attachers = new Map<string, Attacher>();
let server = document;
let version = 0;
let failed = false;
let queue: Promise<void> = Promise.resolve();
let strategies = { visibleMargin: "0px", idleTimeout: 0 };

const parse = (html: string): Document => new DOMParser().parseFromString(html, "text/html");

// What the browser makes later is written first, and starts after that.
let starts: (() => void)[] | undefined;

const roots = createRoots<Instance>({
  batch(attach) {
    const all: (() => void)[] = [];
    starts = all;
    attach();
    starts = undefined;
    for (const one of all) one();
  },
  view: () => window,
  strategies: () => strategies,
  isReady: (id) => attachers.get(id)?.attach !== undefined,
  fetch: fetchAttacher,
  within: () => document,
  holds: (root) => root.isConnected,
  start(root, id, old) {
    const { attach, code = "" } = attachers.get(id) ?? {};
    if (id.startsWith("-")) root.setAttribute("data-enhanced", "");
    if (attach === undefined) return undefined;
    const held = root as Element & { $h?: ((go: () => void) => void) | undefined };
    const all = starts;
    held.$h = all && ((go) => {
      const bound = $instance().bind(go);
      all.push(() => {
        try {
          bound();
        } catch (error) {
          root.removeAttribute("data-enhanced");
          reportError(error);
        }
      });
    });
    return { id, code, ...startRecorded(attach, root, old?.record) };
  },
});
const { liveOf, runningOf, besideOf, pair, patch, restart } = createPatcher({ roots, holds: (live) => live.isConnected, refusesScripts: true });

function enqueue(work: () => void | Promise<void>): Promise<void> {
  queue = queue.then(async () => {
    try {
      await work();
    } catch (error) {
      if (!(error instanceof Lost)) console.error(error);
      location.reload();
    }
  });
  return queue;
}

async function fetchAttacher(id: string): Promise<void> {
  for (let refreshed = false; ; ) {
    const wanted = attachers.get(id);
    if (wanted === undefined || wanted.attach !== undefined) return;
    try {
      const { default: attach } = (await import(wanted.url)) as { default: Attach };
      if (attachers.get(id) === wanted) attachers.set(id, { ...wanted, attach });
    } catch (error) {
      if (refreshed) throw error;
      refreshed = true;
      await enqueue(refresh);
    }
  }
}

async function load(components: PageInfo["components"]): Promise<void> {
  await Promise.all(
    Object.entries(components).map(async ([id, { url, code, eager }]) => {
      const { attach, code: old } = attachers.get(id) ?? {};
      if (attach === undefined ? !eager : old === code) {
        attachers.set(id, { url, code, attach });
        return;
      }
      const module = (await import(url)) as { default: Attach };
      attachers.set(id, { url, code, attach: module.default });
      forgetReports(id);
    }),
  );
}

const covers = (owner: Element, root: Element): boolean => reachOf(owner).some((reached) => reached.contains(root));

function ownersReach(root: Element): Element {
  for (const element of reachOf(root).flatMap((reached) => [reached, ...reached.querySelectorAll("[data-r],[data-t],[data-o]")])) {
    for (const name of ["data-r", "data-t", "data-o"]) {
      const marker = element.getAttribute(name);
      if (marker === null) continue;
      const id = marker.slice(0, marker.lastIndexOf("."));
      const owner = name !== "data-o" && element.matches(`[data-c="${id}"],[data-b~="${id}"]`) ? element : rootAround(element, id);
      if (owner !== undefined && owner !== root && covers(owner, root) && runningOf(owner) !== undefined) return ownersReach(owner);
    }
  }
  return root;
}

function restoreStale(): void {
  const stale = new Set<Element>();
  const isOld = (instance: Instance): boolean => {
    const component = attachers.get(instance.id);
    return component !== undefined && instance.code !== component.code;
  };
  const known = new Map<Element, Element>();
  for (const root of server.querySelectorAll("[data-c]")) if ((runningOf(root) ?? besideOf(root)) !== undefined) known.set(liveOf(root) as Element, root);
  for (const root of server.querySelectorAll("[data-c]")) {
    if ([runningOf(root), besideOf(root)].some((instance) => instance !== undefined && isOld(instance))) stale.add(ownersReach(root));
  }
  // A root of a branch that was hidden when the page was built has no place in that page, so the one around it restarts.
  for (const [root, instance] of [...roots.running, ...roots.beside]) {
    if (!isOld(instance)) continue;
    for (let around: Element | undefined = root; around !== undefined; around = roots.above(around)) {
      const found = known.get(around);
      if (found === undefined) continue;
      stale.add(ownersReach(found));
      break;
    }
  }
  for (const root of stale) {
    if ([...stale].some((other) => other !== root && covers(other, root))) continue;
    restart(reachOf(root), new Map(reachOf(root).flatMap(rootsIn).flatMap((inside) => (runningOf(inside) === undefined ? [] : [[inside, runningOf(inside)] as const]))));
  }
}

function apply(html: string): void {
  const next = parse(html);
  patch(server.documentElement, next.documentElement);
  server = next;
}

async function refresh(): Promise<void> {
  const url = new URL("page", import.meta.url);
  url.searchParams.set("path", location.pathname);
  const info = (await (await fetch(url)).json()) as PageInfo;
  if (info.html === "") {
    if (info.errors.length === 0) return location.reload();
    failed = true;
    return showErrors(info.errors);
  }
  await load(info.components);
  apply(info.html);
  restoreStale();
  version = info.version;
  failed = false;
  showErrors(info.errors);
}

function swapStylesheets(changes: readonly { from: string; to: string }[]): void {
  for (const { from, to } of changes) {
    for (const link of server.querySelectorAll('link[rel="stylesheet"]')) {
      if (link.getAttribute("href") !== from) continue;
      (liveOf(link) as Element).setAttribute("href", to);
      link.setAttribute("href", to);
    }
  }
}

function listen(id: string, page: PageInfo): void {
  const source = new EventSource(new URL("events", import.meta.url));
  const on = <T>(type: string, handle: (data: T & { server: string; version: number }) => void | Promise<void>): void => {
    source.addEventListener(type, (event) => {
      // The browser has an `error` event of its own, with no data, for a connection that ends.
      if (!(event instanceof MessageEvent)) return;
      const data = JSON.parse(event.data as string);
      void enqueue(async () => {
        if (data.server !== id) return location.reload();
        if (page.html === "" && (type !== "error" || data.version !== page.version)) return location.reload();
        await handle(data);
      });
    });
  };
  on<{ errors: readonly ShownError[] }>("error", async ({ errors, version: latest }) => {
    if (page.html === "") return showErrors(errors.length > 0 ? errors : page.errors);
    if (errors.length > 0) return showErrors(errors);
    if (latest > version || failed) return refresh();
    showErrors([]);
  });
  on("html", refresh);
  on<{ components: readonly { id: string; url: string; code: string }[] }>("component", async (data) => {
    const used = data.components.filter(({ id: changed }) => attachers.has(changed));
    await load(Object.fromEntries(used.map((component) => [component.id, { ...component, eager: false }])));
    restoreStale();
    version = data.version;
  });
  on<{ changes: readonly { from: string; to: string }[] }>("css", (data) => {
    swapStylesheets(data.changes);
    version = data.version;
  });
  on("reload", () => location.reload());
}

// The components of a root, the outermost first. Captures too long for an attribute are in an island, the innermost component's first.
function labelOf(info: NonNullable<PageInfo["explain"]>, element: Element): string {
  const outermost = element.getAttribute("data-c") ?? "";
  const islands = [...element.querySelectorAll("script[data-d]")].filter((script) => script.parentElement?.closest("[data-c]") === element);
  const texts = [outermost, ...(element.getAttribute("data-b")?.split(" ") ?? [])].reverse().flatMap((id) => {
    const about = info[id];
    if (about === undefined) return [];
    const captured = element.getAttribute(id === outermost ? "data-p" : `data-p-${id}`) ?? (about.captures.length === 0 ? null : (islands.shift()?.textContent ?? null));
    const values = captured === null ? [] : (JSON.parse(captured) as unknown[]);
    const captures = values.map((value, index) => `\n  ${about.captures[index] ?? index}: ${JSON.stringify(value).slice(0, 80)}`);
    return [`${about.name}  ${about.bytes} bytes${about.gzip > about.budget ? `, ${about.gzip} with gzip is over the budget of ${about.budget}` : ""}, load ${element.getAttribute("data-l") ?? "eager"}, ${captured?.length ?? 0} captured${captures.join("")}`];
  });
  return texts.reverse().join("\n");
}

function explain(info: NonNullable<PageInfo["explain"]>): void {
  const draw = (): void => {
    showLabels(
      [...roots.running.keys(), ...roots.waiting.keys()].flatMap((element) => {
        const text = labelOf(info, element);
        return text === "" ? [] : [{ element, text }];
      }),
    );
  };
  draw();
  addEventListener("resize", draw);
}

export function start(page: PageInfo, attach: Readonly<Record<string, Attach>>): void {
  for (const script of document.querySelectorAll("script[src]")) {
    if (script.getAttribute("src")?.startsWith(`${new URL("entry.js", import.meta.url).pathname}?t=`)) script.remove();
  }
  document.head.normalize();
  version = page.version;
  if (page.html !== "") {
    server = parse(page.html);
    pair(server.documentElement, document.documentElement);
    strategies = page.load ?? strategies;
    for (const [id, { url, code }] of Object.entries(page.components)) attachers.set(id, { url, code, attach: attach[id] });
    roots.attach(rootsIn(document));
    if (page.explain !== undefined) explain(page.explain);
  }
  showErrors(page.errors);
  listen(page.server, page);
}
