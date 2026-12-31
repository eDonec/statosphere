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
  // `old` is the instance whose place this one takes after an edit. A root may start a behaviour beside its component.
  start(root: Element, id: string, old?: Instance): Instance | undefined;
  // Runs `attach` for the roots that the page got after its start.
  batch?(attach: () => void): void;
  // Where a branch can show a root later, and whether a root is there now.
  within(): Element | Document;
  holds(root: Element): boolean;
}

// The roots to start at once, whatever their strategy, each with the instance it follows.
export type Resumed<Instance> = ReadonlyMap<Node | undefined, Instance | undefined>;

export interface Roots<Instance extends Running> {
  readonly running: ReadonlyMap<Element, Instance>;
  readonly waiting: ReadonlyMap<Element, AbortController>;
  // The behaviours that run on the root of a component.
  readonly beside: ReadonlyMap<Element, Instance>;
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

interface Part<Instance> {
  idOf(root: Element): string;
  loadOf(root: Element): string | null;
  run(root: Element, start: () => Instance | undefined): Instance | undefined;
  readonly running: Map<Element, Instance>;
  readonly waiting: Map<Element, AbortController>;
}

interface Job<Instance> {
  part: Part<Instance>;
  root: Element;
}

const idOf = (root: Element): string => root.getAttribute("data-c") ?? "";
const besideOf = (root: Element): string => root.getAttribute("data-u") ?? "";

function write(root: Element, name: string, value: string | null): void {
  if (value === null) root.removeAttribute(name);
  else root.setAttribute(name, value);
}

// A behaviour reads its props from `data-p`, which belongs to the component, and `data-enhanced` tells of the component alone.
function besideComponent<Result>(root: Element, start: () => Result): Result {
  const [data, enhanced] = [root.getAttribute("data-p"), root.getAttribute("data-enhanced")];
  write(root, "data-p", root.getAttribute(`data-p-${besideOf(root).toLowerCase()}`));
  try {
    return start();
  } finally {
    write(root, "data-p", data);
    write(root, "data-enhanced", enhanced);
  }
}

export function createRoots<Instance extends Running>({ view, strategies, isReady, fetch, start, batch, within: container, holds }: RootsOptions<Instance>): Roots<Instance> {
  const component: Part<Instance> = { idOf, loadOf: (root) => root.getAttribute("data-l"), run: (_, start) => start(), running: new Map(), waiting: new Map() };
  const behaviour: Part<Instance> = {
    idOf: besideOf,
    loadOf: (root) => root.getAttribute(`data-l-${besideOf(root).toLowerCase()}`),
    run: besideComponent,
    running: new Map(),
    waiting: new Map(),
  };
  // The start of a component that is still fetched, which its behaviour waits for.
  const starting = new WeakMap<Element, Promise<void>>();
  // The behaviours that share the trigger of their component, since the browser does not say which of two would come first.
  const followers = new WeakMap<Element, () => void>();
  const parents = new WeakMap<Element, Element>();
  // The components that have started or failed, and the jobs whose root waits for one that has not.
  const started = new WeakSet<Element>();
  let held: { job: Job<Instance>; stop: AbortController }[] = [];
  let seen = new WeakSet<Element>();
  let observer: MutationObserver | undefined;
  let eagerDone: Promise<unknown> = Promise.resolve();

  const isInside = (root: Element, node: Node): boolean => {
    for (let at: Element | undefined = root; at !== undefined; at = parents.get(at)) if (node.contains(at)) return true;
    return false;
  };

  const waitedBy = (root: Element): (Element | undefined)[] =>
    (root.getAttribute("data-w") ?? "").split(" ").filter((id) => id !== "").map((id) => root.parentElement?.closest(`[data-c="${id}"]`) ?? undefined);

  const mayStart = (root: Element): boolean =>
    waitedBy(root).every((around) => around !== undefined && started.has(around));

  // The components a late one starts with it, which are fetched together.
  const inside = (root: Element): string[] => {
    const together = new Set([root]);
    return [...root.querySelectorAll("[data-w]:not([data-l])")].filter((one) => waitedBy(one).some((around) => around !== undefined && together.has(around)) && together.add(one)).flatMap((one) => (one.hasAttribute("data-u") ? [idOf(one), besideOf(one)] : [idOf(one)]));
  };

  const release = (): void => {
    const free = held.filter(({ job, stop }) => !stop.signal.aborted && mayStart(job.root));
    if (free.length === 0) return;
    held = held.filter((one) => !one.stop.signal.aborted && !free.includes(one));
    for (const { job, stop } of free) {
      job.part.waiting.delete(job.root);
      stop.abort();
    }
    begin(free.map(({ job }) => job), new Map());
  };

  const attachNow = ({ part, root }: Job<Instance>, old?: Instance): void => {
    if (!holds(root)) {
      seen.delete(root);
      return;
    }
    const parent = rootAround(root);
    if (parent !== undefined) parents.set(root, parent);
    const instance = part.run(root, () => start(root, part.idOf(root), old));
    if (instance !== undefined) part.running.set(root, instance);
    if (part !== component) return;
    started.add(root);
    if (root.hasAttribute("data-l") || root.hasAttribute("data-w")) release();
  };

  const wait = ({ part, root }: Job<Instance>): AbortController => {
    const stop = new AbortController();
    part.waiting.set(root, stop);
    return stop;
  };

  const attachWaiting = (job: Job<Instance>, stop: AbortController, old?: Instance): void => {
    if (stop.signal.aborted) return;
    job.part.waiting.delete(job.root);
    stop.abort();
    attachNow(job, old);
  };

  const resumedBy = ({ part, root }: Job<Instance>, resumed: Resumed<Instance>): Instance | undefined => (part === component ? resumed.get(root) : undefined);

  // A context is read from the root around, which must have attached first, so these keep the order of the document.
  const attachTogether = async (jobs: readonly Job<Instance>[], resumed: Resumed<Instance>): Promise<void> => {
    const stops = jobs.map(wait);
    await Promise.all([...new Set(jobs.map(({ part, root }) => part.idOf(root)))].map((id) => fetch(id).catch(reportError)));
    jobs.forEach((job, index) => {
      attachWaiting(job, stops[index] as AbortController, resumedBy(job, resumed));
    });
  };

  const attachLater = (job: Job<Instance>, load: string): void => {
    const { part, root } = job;
    const window = view();
    const stop = wait(job);
    const { signal } = stop;
    let isTriggered = false;
    const finish = async (): Promise<void> => {
      const first = part === behaviour ? starting.get(root) : undefined;
      try {
        await Promise.all([fetch(part.idOf(root)), ...(part === component ? inside(root) : []).map((id) => fetch(id).catch(reportError))]);
        await eagerDone;
      } catch (error) {
        reportError(error);
        if (part === component && !signal.aborted) {
          started.add(root);
          release();
        }
        return;
      }
      await first;
      attachWaiting(job, stop);
    };
    const begin = (): void => {
      if (isTriggered || signal.aborted) return;
      isTriggered = true;
      const done = finish();
      if (part !== component) return;
      starting.set(root, done);
      followers.get(root)?.();
    };
    if (part === component) {
      starting.delete(root);
      followers.delete(root);
    } else if (component.waiting.has(root) && component.loadOf(root) === load) {
      if (starting.has(root)) begin();
      else followers.set(root, begin);
      return;
    }
    if (load === "visible") {
      const observer = new window.IntersectionObserver(
        (entries) => {
          if (entries.some((entry) => entry.isIntersecting)) begin();
        },
        { rootMargin: strategies().visibleMargin },
      );
      observer.observe(root);
      signal.addEventListener("abort", () => observer.disconnect());
    } else if (load === "idle") {
      if ("requestIdleCallback" in window) window.requestIdleCallback(begin, { timeout: strategies().idleTimeout });
      else (window as Window).setTimeout(begin, strategies().idleTimeout);
    } else if (load === "interact") {
      for (const type of ["pointerenter", "focusin", "touchstart"]) root.addEventListener(type, begin, { signal });
    } else if (load.startsWith("interact:")) {
      const page = root.ownerDocument;
      const isUsed = (test: (watched: Element) => boolean): boolean => [root, page.getElementById(load.slice("interact:".length))].some((watched) => watched !== null && test(watched));
      for (const type of ["pointerenter", "focusin", "touchstart"]) page.addEventListener(type, ({ target }) => isUsed((watched) => watched.contains(target as Node)) && begin(), { signal, capture: true });
      if (isUsed((watched) => watched.matches(":hover,:focus-within"))) begin();
    } else {
      const query = window.matchMedia(load.slice("media:".length));
      const check = (): void => {
        if (query.matches) begin();
      };
      query.addEventListener("change", check, { signal });
      check();
    }
  };

  const begin = (jobs: readonly Job<Instance>[], resumed: Resumed<Instance>): void => {
    const eager = jobs.filter(({ part, root }) => part.loadOf(root) === null || resumed.has(root));
    const ready = eager.every(({ part, root }) => isReady(part.idOf(root)));
    if (!ready) eagerDone = Promise.all([eagerDone, attachTogether(eager, resumed)]);
    for (const job of jobs) {
      if (!eager.includes(job)) attachLater(job, job.part.loadOf(job.root) as string);
      else if (ready) attachNow(job, resumedBy(job, resumed));
    }
  };

  const attach = (roots: readonly Element[], resumed: Resumed<Instance> = new Map()): void => {
      for (const root of roots) seen.add(root);
      const beside = roots.filter((root) => root.hasAttribute("data-u"));
      const jobs = [...roots.map((root) => ({ part: component, root })), ...beside.map((root) => ({ part: behaviour, root }))];
      const free = jobs.filter((job) => resumed.has(job.root) || mayStart(job.root));
      for (const job of jobs) if (!free.includes(job)) held.push({ job, stop: wait(job) });
      begin(free, resumed);
  };

  const watch = (): void => {
    if (observer !== undefined) return;
    observer = new (view().MutationObserver)(() => {
      const shown = [...container().querySelectorAll("[data-c]")].filter((root) => !seen.has(root) && holds(root));
      if (shown.length === 0) return;
      if (batch === undefined) attach(shown);
      else batch(() => attach(shown));
    });
    observer.observe(container(), { childList: true, subtree: true });
  };

  return {
    running: component.running,
    waiting: component.waiting,
    beside: behaviour.running,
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
      for (const { running, waiting } of [behaviour, component]) {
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
      }
      if (errors.length > 0) throw errors[0];
    },
  };
}
