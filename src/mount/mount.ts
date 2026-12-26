import type { LibraryManifest } from "../build/library-manifest.ts";
import { createPatcher, holesIn } from "../dev/browser/patch.ts";
import { createRoots } from "../dev/browser/roots.ts";
import { addressOf, checkLibrary, type LibraryComponentFunction, type RenderedComponent, renderComponent } from "../library/render.ts";
import { headToken, urlOfFile } from "../render/tokens.ts";
import { chunksIn } from "./window.ts";

export type Holes = ReadonlyMap<string, HTMLElement>;

export interface MountOptions {
  assets: string;
  onHoles?: (holes: Holes) => void;
}

export interface Mount<Props extends object> {
  update(props: Props): Promise<void>;
  dispose(): void;
}

const mounted = new WeakMap<Element, () => void>();
const counts = new WeakMap<Document, number>();

function nextPrefix(document: Document): string {
  const count = (counts.get(document) ?? 0) + 1;
  counts.set(document, count);
  return `s${count}_`;
}

// In a page whose scripts run, `<noscript>` holds text, and elements in it would load their pictures.
function closeNoscripts(within: ParentNode): void {
  for (const template of within.querySelectorAll("template")) closeNoscripts(template.content);
  for (const element of within.querySelectorAll("noscript")) element.textContent = element.innerHTML;
}

function parse(element: Element, { html }: RenderedComponent, names: ReadonlySet<string>, component: string): Element {
  if (html.includes(`>${headToken}`)) throw new Error(`\`${component}\` writes a whole document, which has no place in an element. Mount the component inside it.`);
  const holder = element.ownerDocument.implementation.createHTMLDocument("").createElementNS(element.namespaceURI, element.localName);
  holder.innerHTML = html;
  closeNoscripts(holder);
  const found = new Set(holesIn(holder).map((hole) => hole.getAttribute("data-h")));
  const lost = [...names].find((name) => !found.has(name));
  if (lost !== undefined) throw new Error(`The hole \`${lost}\` in \`${component}\` stands where the HTML parser drops its element. Give it a \`tag\` that may stand there.`);
  return holder;
}

export async function mount<Props extends object>(
  library: LibraryManifest,
  element: Element,
  component: LibraryComponentFunction<Props>,
  props: NoInfer<Props>,
  options: MountOptions,
): Promise<Mount<Props>> {
  checkLibrary(library, "mount");
  const files = library.mount;
  if (files === undefined) throw new Error(`The library \`${library.package}\` has no client chunks for \`mount\`. Build it with \`library: { mount: true }\`.`);
  if (element?.nodeType !== 1) throw new TypeError("The second argument of mount is not an element.");
  if (typeof component !== "function") throw new TypeError(`The third argument of mount is ${component === null ? "null" : typeof component}, not a component.`);
  const assets = addressOf(options?.assets, "mount");
  const { onHoles } = options;
  const document = element.ownerDocument;
  const urlOf = (file: string): string => new URL(assets + urlOfFile(file), document.baseURI).href;
  const chunks = chunksIn(document, { frame: urlOf(files.frame), chunkOf: (id) => urlOf(files.chunks[id] as string) });

  const roots = createRoots({
    view: () => (document.defaultView ?? window) as Window & typeof globalThis,
    strategies: () => library.load,
    isReady: chunks.isReady,
    fetch: chunks.fetch,
    start(root) {
      const stop = chunks.start(root.getAttribute("data-c") ?? "", root);
      if (stop === undefined) return undefined;
      return {
        dispose() {
          try {
            stop();
          } catch (error) {
            reportError(error);
          }
        },
      };
    },
  });
  const patcher = createPatcher({ roots, holds: (live) => element.contains(live), refusesScripts: false });
  const idPrefix = nextPrefix(document);
  let last: Element | undefined;
  let asked = 0;
  let shown = 0;
  let disposed = false;

  const show = (rendered: RenderedComponent, names: ReadonlySet<string>, order: number): void => {
    if (disposed || order < shown) return;
    const next = parse(element, rendered, names, component.name);
    const before = new Map(patcher.holes);
    const from = last ?? next.cloneNode(false);
    try {
      if (last === undefined) patcher.fill(element, from, next);
      else patcher.patch(last, next);
    } catch {
      roots.dispose(element);
      patcher.fill(element, from, next);
    }
    last = next;
    shown = order;
    for (const name of patcher.holes.keys()) if (!names.has(name)) patcher.holes.delete(name);
    if (before.size === patcher.holes.size && [...before].every(([name, hole]) => patcher.holes.get(name) === hole)) return;
    try {
      onHoles?.(new Map(patcher.holes));
    } catch (error) {
      reportError(error);
    }
  };

  const render = async (given: Props): Promise<void> => {
    asked += 1;
    const order = asked;
    const names = new Set<string>();
    const rendered = renderComponent({ library, component, props: given, assets, holes: names, idPrefix });
    show(rendered instanceof Promise ? await rendered : rendered, names, order);
  };

  const dispose = (): void => {
    if (disposed) return;
    disposed = true;
    roots.dispose(element);
    element.replaceChildren();
    patcher.holes.clear();
    if (mounted.get(element) === dispose) mounted.delete(element);
  };

  mounted.get(element)?.();
  mounted.set(element, dispose);
  try {
    await render(props);
  } catch (error) {
    dispose();
    throw error;
  }
  return {
    async update(next) {
      if (disposed) throw new Error(`The mount of \`${component.name}\` was disposed, so it takes no update.`);
      await render(next);
    },
    dispose,
  };
}
