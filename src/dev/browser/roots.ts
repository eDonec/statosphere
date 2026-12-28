export interface LoadStrategies {
  visibleMargin: string;
  idleTimeout: number;
}

export interface Running {
  dispose(): void;
}

export interface RootsOptions<Instance extends Running> {
  view(): Window & typeof globalThis;
  strategies(): LoadStrategies;
  // Whether the attach function of a component is here, so that a root can start at once.
  isReady(id: string): boolean;
  fetch(id: string): Promise<void>;
  // `old` is the instance whose place this one takes after an edit.
  start(root: Element, old?: Instance): Instance | undefined;
  // Where a branch can show a root later, and whether a root is there now.
  within(): Element | Document;
  holds(root: Element): boolean;
}

// The roots to start at once, whatever their strategy, each with the instance it follows.
export type Resumed<Instance> = ReadonlyMap<Node | undefined, Instance | undefined>;

export interface Roots<Instance extends Running> {
  readonly running: ReadonlyMap<Element, Instance>;
  readonly waiting: ReadonlyMap<Element, AbortController>;
  attach(roots: readonly Element[], resumed?: Resumed<Instance>): void;
  // The nearest root around one when it started, which still tells once a branch has taken it out of the page.
  above(root: Element): Element | undefined;
  // Without a node, every root, also one that a script took out of the document.
  dispose(within?: Node): void;
}

export const isRoot = (node: Node): boolean => node.nodeType === 1 && (node as Element).hasAttribute("data-c");

export function rootsIn(node: Node): Element[] {
  if (node.nodeType !== 1 && node.nodeType !== 9) return [];
  return [...(isRoot(node) ? [node as Element] : []), ...(node as Element | Document).querySelectorAll("[data-c]")];
}

// The root of a component with no element of its own: a template before its children, which stand to the end of the element around it.
export const isAnchor = (node: Node): boolean => node.nodeName === "TEMPLATE" && isRoot(node);

export function reachOf(root: Element): Element[] {
  const found = [root];
  if (isAnchor(root)) for (let next = root.nextElementSibling; next !== null; next = next.nextElementSibling) found.push(next);
  return found;
}

// The nearest root around an element, or the nearest of one component.
export function rootAround(from: Element, id?: string): Element | undefined {
  let ended = 0;
  for (let at: Element | null = from; at !== null; ) {
    const before: Element | null = at.previousElementSibling;
    at = before ?? at.parentElement;
    if (at === null || (before !== null && at.localName !== "template")) continue;
    if (id !== undefined && at.matches(`[data-x~="/${id}"]`)) ended += 1;
    else if (at.matches(id === undefined ? "[data-c]" : `[data-c="${id}"],[data-b~="${id}"]`)) {
      if (ended === 0) return at;
      ended -= 1;
    }
  }
  return undefined;
}

const idOf = (root: Element): string => root.getAttribute("data-c") ?? "";

export function createRoots<Instance extends Running>({ view, strategies, isReady, fetch, start, within: container, holds }: RootsOptions<Instance>): Roots<Instance> {
  const running = new Map<Element, Instance>();
  const waiting = new Map<Element, AbortController>();
  const parents = new WeakMap<Element, Element>();
  let seen = new WeakSet<Element>();
  let observer: MutationObserver | undefined;
  let eagerDone: Promise<unknown> = Promise.resolve();

  const isInside = (root: Element, node: Node): boolean => {
    for (let at: Element | undefined = root; at !== undefined; at = parents.get(at)) if (node.contains(at)) return true;
    return false;
  };

  const attachNow = (root: Element, old?: Instance): void => {
    if (!holds(root)) {
      seen.delete(root);
      return;
    }
    const parent = rootAround(root);
    if (parent !== undefined) parents.set(root, parent);
    const instance = start(root, old);
    if (instance !== undefined) running.set(root, instance);
  };

  const wait = (root: Element): AbortController => {
    const stop = new AbortController();
    waiting.set(root, stop);
    return stop;
  };

  const attachWaiting = (root: Element, stop: AbortController, old?: Instance): void => {
    if (stop.signal.aborted) return;
    waiting.delete(root);
    stop.abort();
    attachNow(root, old);
  };

  // A context is read from the root around, which must have attached first, so these keep the order of the document.
  const attachTogether = async (roots: readonly Element[], resumed: Resumed<Instance>): Promise<void> => {
    const stops = roots.map(wait);
    await Promise.all([...new Set(roots.map(idOf))].map((id) => fetch(id).catch(reportError)));
    roots.forEach((root, index) => {
      attachWaiting(root, stops[index] as AbortController, resumed.get(root));
    });
  };

  const attachLater = (root: Element, load: string): void => {
    const window = view();
    const stop = wait(root);
    const { signal } = stop;
    let started = false;
    const begin = async (): Promise<void> => {
      if (started || signal.aborted) return;
      started = true;
      try {
        await fetch(idOf(root));
        await eagerDone;
      } catch (error) {
        reportError(error);
        return;
      }
      attachWaiting(root, stop);
    };
    if (load === "visible") {
      const observer = new window.IntersectionObserver(
        (entries) => {
          if (entries.some((entry) => entry.isIntersecting)) void begin();
        },
        { rootMargin: strategies().visibleMargin },
      );
      observer.observe(root);
      signal.addEventListener("abort", () => observer.disconnect());
    } else if (load === "idle") {
      if ("requestIdleCallback" in window) window.requestIdleCallback(() => void begin());
      else (window as Window).setTimeout(begin, strategies().idleTimeout);
    } else if (load === "interact") {
      for (const type of ["pointerenter", "focusin", "touchstart"]) root.addEventListener(type, begin, { signal });
    } else {
      const query = window.matchMedia(load.slice("media:".length));
      const check = (): void => {
        if (query.matches) void begin();
      };
      query.addEventListener("change", check, { signal });
      check();
    }
  };

  const attach = (roots: readonly Element[], resumed: Resumed<Instance> = new Map()): void => {
      for (const root of roots) seen.add(root);
      const eager = roots.filter((root) => !root.hasAttribute("data-l") || resumed.has(root));
      const ready = eager.every((root) => isReady(idOf(root)));
      if (!ready) eagerDone = Promise.all([eagerDone, attachTogether(eager, resumed)]);
      for (const root of roots) {
        if (!eager.includes(root)) attachLater(root, root.getAttribute("data-l") as string);
        else if (ready) attachNow(root, resumed.get(root));
      }
  };

  const watch = (): void => {
    if (observer !== undefined) return;
    observer = new (view().MutationObserver)(() => {
      const shown = [...container().querySelectorAll("[data-c]")].filter((root) => !seen.has(root) && holds(root));
      if (shown.length > 0) attach(shown);
    });
    observer.observe(container(), { childList: true, subtree: true });
  };

  return {
    running,
    waiting,
    above: (root) => parents.get(root),
    attach(roots, resumed) {
      watch();
      attach(roots, resumed);
    },
    dispose(within) {
      if (within === undefined) {
        observer?.disconnect();
        observer = undefined;
        seen = new WeakSet();
      }
      const errors: unknown[] = [];
      for (const [root, instance] of running) {
        if (within !== undefined && !isInside(root, within)) continue;
        running.delete(root);
        try {
          instance.dispose();
        } catch (error) {
          errors.push(error);
        }
      }
      for (const [root, stop] of waiting) {
        if (within !== undefined && !isInside(root, within)) continue;
        stop.abort();
        waiting.delete(root);
      }
      if (errors.length > 0) throw errors[0];
    },
  };
}
