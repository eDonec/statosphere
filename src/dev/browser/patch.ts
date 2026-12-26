import { isRoot, type Roots, rootsIn, type Running } from "./roots.ts";

export class Lost extends Error {}

export interface PatcherOptions<Instance extends Running> {
  roots: Roots<Instance>;
  holds(live: Node): boolean;
  // Whether a new or changed script is refused, as a page has to load again to run it, or is content like any other.
  refusesScripts: boolean;
}

export interface Patcher<Instance extends Running> {
  readonly holes: Map<string, HTMLElement>;
  liveOf(node: Node): Node;
  runningOf(root: Element): Instance | undefined;
  pair(from: Node, to: Node): void;
  patch(from: Node, to: Node): void;
  replace(from: Node, to: Node, resumed?: readonly Node[]): void;
  fill(live: Element, from: Node, to: Node): void;
}

const elementOf = (node: Node): Element | undefined => (node.nodeType === 1 ? (node as Element) : undefined);
const holeOf = (node: Node): string | null => elementOf(node)?.getAttribute("data-h") ?? null;
const holds = (node: Node, tag: string): boolean => node.nodeName === tag || (elementOf(node)?.querySelector(tag) ?? null) !== null;
// The data of an instance is a script that never runs, so it can be replaced with its root.
const runs = (node: Node): boolean => (node.nodeName === "SCRIPT" ? elementOf(node)?.hasAttribute("data-d") !== true : (elementOf(node)?.querySelector("script:not([data-d])") ?? null) !== null);
const same = (a: Node, b: Node): boolean => a.isEqualNode(b) && (!holds(a, "TEMPLATE") || elementOf(a)?.outerHTML === elementOf(b)?.outerHTML);

export function holesIn(node: Node): HTMLElement[] {
  const element = elementOf(node);
  if (element === undefined) return [];
  const inside = [...element.querySelectorAll<HTMLElement>("[data-h],template")];
  return (element.matches("[data-h],template") ? [element as HTMLElement, ...inside] : inside).flatMap((found) =>
    found.hasAttribute("data-h") ? [found] : [...(found as HTMLTemplateElement).content.childNodes].flatMap(holesIn),
  );
}

function syncAttributes(from: Element, to: Element, live: Element): void {
  for (const name of from.getAttributeNames()) if (!to.hasAttribute(name)) live.removeAttribute(name);
  for (const { name, value } of to.attributes) if (from.getAttribute(name) !== value) live.setAttribute(name, value);
}

// `moveBefore` keeps the focus and the caret, and only takes a node from one place of a document to another.
function move(parent: Node & { moveBefore?: (node: Node, before: Node | null) => void }, node: Node, before: Node): void {
  if (parent.moveBefore !== undefined && node.isConnected && parent.isConnected && node.ownerDocument === parent.ownerDocument) {
    try {
      parent.moveBefore(node, before);
      return;
    } catch {}
  }
  parent.insertBefore(node, before);
}

export function createPatcher<Instance extends Running>({ roots, holds: holdsLive, refusesScripts }: PatcherOptions<Instance>): Patcher<Instance> {
  const pairs = new WeakMap<Node, Node>();
  const holes = new Map<string, HTMLElement>();
  let before = new Map<string, Node>();
  let leaving: (() => Node | undefined)[] = [];
  let arrived: Element[] = [];
  let again = new Set<Node | undefined>();

  const runningOf = (root: Element): Instance | undefined => roots.running.get(pairs.get(root) as Element);

  const liveOf = (node: Node): Node => {
    const live = pairs.get(node);
    if (live === undefined || !holdsLive(live)) throw new Lost();
    return live;
  };

  const pair = (from: Node, to: Node): void => {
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
  };

  const carry = (from: Node, to: Node): void => {
    const live = pairs.get(from);
    if (live !== undefined) pairs.set(to, live);
    from.childNodes.forEach((child, index) => {
      const other = to.childNodes[index];
      if (other !== undefined) carry(child, other);
    });
  };

  // Puts the elements that fill the holes of an earlier pass in the place of the new empty ones, and an empty one where each was.
  const keepHoles = (nodes: readonly HTMLElement[], places: readonly HTMLElement[]): void => {
    places.forEach((place, index) => {
      const name = place.getAttribute("data-h") as string;
      const kept = holes.get(name);
      if (kept === undefined || kept.localName !== place.localName) {
        holes.set(name, place);
        return;
      }
      const left = before.get(name);
      syncAttributes((left as Element | undefined) ?? kept, place, kept);
      if (kept.parentNode !== null) {
        const empty = place.cloneNode(false);
        kept.parentNode.insertBefore(empty, kept);
        if (left !== undefined && pairs.get(left) === kept) pairs.set(left, empty);
      }
      move(place.parentNode as Node, kept, place);
      place.remove();
      const node = nodes[index] as Node;
      if (pairs.has(node)) pairs.set(node, kept);
    });
  };

  const place = (node: Node, parent: Node, next: Node | null, resumed: readonly Node[]): void => {
    if (refusesScripts && runs(node)) throw new Lost();
    const live = (parent.ownerDocument ?? (parent as Document)).importNode(node, true);
    const found = rootsIn(live);
    const places = holesIn(live);
    parent.insertBefore(live, next);
    pair(node, live);
    for (const root of resumed) again.add(pairs.get(root));
    keepHoles(holesIn(node), places);
    arrived.push(...found);
  };

  const remove = (node: Node): void => {
    const live = liveOf(node);
    roots.dispose(live);
    if (holes.size === 0) live.parentNode?.removeChild(live);
    else leaving.push(() => pairs.get(node));
  };

  const replace = (from: Node, to: Node, resumed: readonly Node[] = []): void => {
    const live = liveOf(from);
    const parent = live.parentNode;
    if (parent === null || (refusesScripts && runs(from))) throw new Lost();
    roots.dispose(live);
    if (holes.size === 0) {
      const next = live.nextSibling;
      parent.removeChild(live);
      place(to, parent, next, resumed);
      return;
    }
    // A hole keeps its focus only while it is in the document, so what goes leaves at the end, when each hole has its new place.
    place(to, parent, live, resumed);
    leaving.push(() => (from === to ? live : pairs.get(from)));
  };

  const attachedIn = (from: Node, to: Node): Element[] => {
    const old = rootsIn(from);
    return rootsIn(to).filter((root, index) => {
      const was = old[index];
      return was !== undefined && was.getAttribute("data-c") === root.getAttribute("data-c") && runningOf(was) !== undefined;
    });
  };

  const patchNode = (from: Node, to: Node): void => {
    if (same(from, to)) {
      carry(from, to);
      return;
    }
    if (refusesScripts && (from.nodeName === "SCRIPT" || to.nodeName === "SCRIPT")) throw new Lost();
    const a = elementOf(from);
    const b = elementOf(to);
    if (from.nodeName !== to.nodeName || holeOf(from) !== holeOf(to) || isRoot(from) || isRoot(to) || ["NOSCRIPT", "TEMPLATE", "SCRIPT"].includes(from.nodeName)) {
      replace(from, to, attachedIn(from, to));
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
    for (let index = 0; index < shared; index += 1) patchNode(old[index] as Node, next[index] as Node);
    for (const extra of old.slice(shared)) remove(extra);
    if (next.length === shared) return;
    const after = end === undefined ? null : liveOf(end);
    if (after !== null && after.parentNode !== live) throw new Lost();
    for (const extra of next.slice(shared)) place(extra, live, after, []);
  };

  const starting = (from: Node): void => {
    before = new Map(holesIn(from).map((hole) => [hole.getAttribute("data-h") as string, hole]));
    leaving = [];
    arrived = [];
    again = new Set();
  };

  const finish = (): void => {
    for (const old of leaving) old()?.parentNode?.removeChild(old() as Node);
    roots.attach(arrived, again);
  };

  return {
    holes,
    liveOf,
    runningOf,
    pair,
    replace(from, to, resumed) {
      starting(from);
      replace(from, to, resumed);
      finish();
    },
    patch(from, to) {
      starting(from);
      patchNode(from, to);
      finish();
    },
    fill(live, from, to) {
      starting(from);
      const mark = live.appendChild(live.ownerDocument.createComment(""));
      for (const child of [...to.childNodes]) place(child, live, null, []);
      pairs.set(to, live);
      while (live.firstChild !== null && live.firstChild !== mark) live.firstChild.remove();
      mark.remove();
      finish();
    },
  };
}
