import { forgetReports } from "./checks.ts";
import { type ShownError, showErrors, showLabels } from "./overlay.ts";

export { $find, $freeze, $loop, $same, $shown } from "./checks.ts";

type Attach = (root: Element) => () => void;

interface PageInfo {
  server: string;
  version: number;
  html: string;
  components: Readonly<Record<string, { url: string; code: string }>>;
  errors: readonly ShownError[];
  explain?: Readonly<Record<string, { name: string; file: string; bytes: number; load: string; captures: readonly string[] }>>;
}

interface Instance {
  id: string;
  code: string;
  dispose: () => void;
}

class Lost extends Error {}

const attachers = new Map<string, { code: string; attach: Attach }>();
const instances = new Map<Element, Instance>();
const pairs = new WeakMap<Node, Node>();
let server = document;
let version = 0;
let failed = false;

const parse = (html: string): Document => new DOMParser().parseFromString(html, "text/html");
const elementOf = (node: Node): Element | undefined => (node.nodeType === Node.ELEMENT_NODE ? (node as Element) : undefined);
const isRoot = (node: Node): boolean => elementOf(node)?.hasAttribute("data-c") === true;
const holds = (node: Node, tag: string): boolean => node.nodeName === tag || (elementOf(node)?.querySelector(tag) ?? null) !== null;
const same = (a: Node, b: Node): boolean => a.isEqualNode(b) && (!holds(a, "TEMPLATE") || elementOf(a)?.outerHTML === elementOf(b)?.outerHTML);

function liveOf(node: Node): Node {
  const live = pairs.get(node);
  if (live === undefined || !live.isConnected) throw new Lost();
  return live;
}

function pair(from: Node, to: Node): void {
  pairs.set(from, to);
  if (from.nodeName === "NOSCRIPT") return;
  const children = [...from.childNodes];
  let candidates = [...to.childNodes];
  for (const [index, child] of children.entries()) {
    const alone = child.cloneNode(false);
    const alike = (node: Node): boolean => node.nodeName === child.nodeName;
    let found = candidates.findIndex((node) => alike(node) && node.cloneNode(false).isEqualNode(alone));
    if (found === -1 && candidates.filter(alike).length === children.slice(index).filter(alike).length) found = candidates.findIndex(alike);
    if (found === -1) continue;
    pair(child, candidates[found] as Node);
    candidates = candidates.slice(found + 1);
  }
}

function carry(from: Node, to: Node): void {
  const live = pairs.get(from);
  if (live !== undefined) pairs.set(to, live);
  from.childNodes.forEach((child, index) => {
    const other = to.childNodes[index];
    if (other !== undefined) carry(child, other);
  });
}

function dispose(within: Node): void {
  for (const [root, instance] of instances) {
    if (root !== within && !within.contains(root)) continue;
    instance.dispose();
    instances.delete(root);
  }
}

function attachRoot(root: Element): void {
  const id = root.getAttribute("data-c") ?? "";
  const component = attachers.get(id);
  if (component === undefined) return;
  try {
    instances.set(root, { id, code: component.code, dispose: component.attach(root) });
    root.setAttribute("data-enhanced", "");
  } catch (error) {
    instances.set(root, { id, code: component.code, dispose: () => undefined });
    reportError(error);
  }
}

function attachAll(within: Element | Document): void {
  const roots = [...within.querySelectorAll("[data-c]")];
  if (within instanceof Element && isRoot(within)) roots.unshift(within);
  for (const root of roots) attachRoot(root);
}

function insert(node: Node, parent: Node, before: Node | null): void {
  if (holds(node, "SCRIPT")) throw new Lost();
  const live = document.importNode(node, true);
  parent.insertBefore(live, before);
  pair(node, live);
  const element = elementOf(live);
  if (element !== undefined) attachAll(element);
}

function remove(node: Node): void {
  const live = liveOf(node);
  dispose(live);
  live.parentNode?.removeChild(live);
}

function replace(from: Node, to: Node): void {
  const live = liveOf(from);
  const parent = live.parentNode;
  if (parent === null || holds(from, "SCRIPT")) throw new Lost();
  const after = live.nextSibling;
  dispose(live);
  parent.removeChild(live);
  insert(to, parent, after);
}

function syncAttributes(from: Element, to: Element, live: Element): void {
  for (const name of from.getAttributeNames()) if (!to.hasAttribute(name)) live.removeAttribute(name);
  for (const { name, value } of to.attributes) if (from.getAttribute(name) !== value) live.setAttribute(name, value);
}

function patch(from: Node, to: Node): void {
  if (same(from, to)) {
    carry(from, to);
    return;
  }
  if (from.nodeName === "SCRIPT" || to.nodeName === "SCRIPT") throw new Lost();
  const a = elementOf(from);
  const b = elementOf(to);
  if (from.nodeName !== to.nodeName || isRoot(from) || isRoot(to) || ["NOSCRIPT", "TEMPLATE"].includes(from.nodeName)) {
    replace(from, to);
    return;
  }
  const live = liveOf(from);
  pairs.set(to, live);
  if (a === undefined || b === undefined) {
    live.nodeValue = to.nodeValue;
    return;
  }
  syncAttributes(a, b, live as Element);
  const old = [...from.childNodes];
  const next = [...to.childNodes];
  while (old.length > 0 && next.length > 0 && same(old[0] as Node, next[0] as Node)) carry(old.shift() as Node, next.shift() as Node);
  let end: Node | undefined;
  while (old.length > 0 && next.length > 0 && same(old.at(-1) as Node, next.at(-1) as Node)) {
    end = old.pop() as Node;
    carry(end, next.pop() as Node);
  }
  const shared = Math.min(old.length, next.length);
  for (let index = 0; index < shared; index += 1) patch(old[index] as Node, next[index] as Node);
  for (const extra of old.slice(shared)) remove(extra);
  if (next.length === shared) return;
  const before = end === undefined ? null : liveOf(end);
  if (before !== null && before.parentNode !== live) throw new Lost();
  for (const extra of next.slice(shared)) insert(extra, live, before);
}

async function load(components: PageInfo["components"]): Promise<void> {
  await Promise.all(
    Object.entries(components).map(async ([id, { url, code }]) => {
      if (attachers.get(id)?.code === code) return;
      const module = (await import(url)) as { default: Attach };
      attachers.set(id, { code, attach: module.default });
      forgetReports(id);
    }),
  );
}

function ownersReach(root: Element): Element {
  for (const element of [root, ...root.querySelectorAll("[data-r],[data-t]")]) {
    const marker = element.getAttribute("data-r") ?? element.getAttribute("data-t");
    if (marker === null) continue;
    const owner = element.closest(`[data-c="${marker.slice(0, marker.lastIndexOf("."))}"]`);
    if (owner !== null && owner !== root && owner.contains(root)) return ownersReach(owner);
  }
  return root;
}

function restoreStale(): void {
  const roots = new Set<Element>();
  for (const root of server.querySelectorAll("[data-c]")) {
    const component = attachers.get(root.getAttribute("data-c") ?? "");
    const instance = instances.get(pairs.get(root) as Element);
    if (component !== undefined && instance?.code !== component.code) roots.add(ownersReach(root));
  }
  for (const root of roots) {
    if ([...roots].some((other) => other !== root && other.contains(root))) continue;
    replace(root, root);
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
  let queue: Promise<unknown> = Promise.resolve();
  const on = <T>(type: string, handle: (data: T & { server: string; version: number }) => void | Promise<void>): void => {
    source.addEventListener(type, (event) => {
      const data = JSON.parse((event as MessageEvent<string>).data);
      queue = queue.then(async () => {
        if (data.server !== id) return location.reload();
        if (page.html === "" && (type !== "error" || data.version !== page.version)) return location.reload();
        try {
          await handle(data);
        } catch (error) {
          if (!(error instanceof Lost)) console.error(error);
          location.reload();
        }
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
    await load(Object.fromEntries(used.map((component) => [component.id, component])));
    restoreStale();
    version = data.version;
  });
  on<{ changes: readonly { from: string; to: string }[] }>("css", (data) => {
    swapStylesheets(data.changes);
    version = data.version;
  });
  on("reload", () => location.reload());
}

function explain(info: NonNullable<PageInfo["explain"]>): void {
  const draw = (): void => {
    showLabels(
      [...instances].flatMap(([element, { id }]) => {
        const about = info[id];
        if (about === undefined) return [];
        const captured = element.getAttribute("data-p");
        const values = captured === null ? [] : (JSON.parse(captured) as unknown[]);
        const captures = values.map((value, index) => `\n  ${about.captures[index] ?? index}: ${JSON.stringify(value).slice(0, 80)}`);
        return [{ element, text: `${about.name}  ${about.bytes} bytes, load ${about.load}, ${captured?.length ?? 0} captured${captures.join("")}` }];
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
    for (const [id, fn] of Object.entries(attach)) attachers.set(id, { code: page.components[id]?.code ?? "", attach: fn });
    attachAll(document);
    if (page.explain !== undefined) explain(page.explain);
  }
  showErrors(page.errors);
  listen(page.server, page);
}
