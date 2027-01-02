import type { LibraryManifest } from "../build/library-manifest.ts";
import { createPatcher, holesIn, Lost } from "../dev/browser/patch.ts";
import { createRoots } from "../dev/browser/roots.ts";
import { addressOf, checkLibrary, type LibraryComponentFunction, type RenderedComponent, renderComponent } from "../library/render.ts";
import { headToken, isPlace, urlOfFile } from "../render/tokens.ts";
import { chunksIn } from "./window.ts";

/** The elements of the holes, by name. */
export type Holes = ReadonlyMap<string, HTMLElement>;

/** The options of `mount`. */
export interface MountOptions {
  /** The address where you serve the library's `dist/_stato/`: a path that starts with `/`, such as `"/blocks/"`, or a whole `https://` address. */
  assets: string;
  /** Called with the elements of all holes each time one comes or goes. */
  onHoles?: (holes: Holes) => void;
}

/** A component that `mount` shows. */
export interface Mount<Props extends object> {
  /** Shows the component with other props, and changes only what differs. An error rejects and leaves the last good content in place. */
  update(props: Props): Promise<void>;
  /** Empties the element and stops the scripts in it. */
  dispose(): void;
}

// What fills a hole is the application's own, also another mount.
function isInHole(element: Element, root: Element): boolean {
  const hole = root.closest("[data-h]");
  return hole !== null && hole !== element && element.contains(hole);
}

const mounted = new WeakMap<Element, () => void>();
let count = 0;

// In a page whose scripts run, `<noscript>` holds text, and elements in it would load their pictures.
// WebKit runs the script of an SVG that a parser made and a script moved, so it goes.
function settle(within: ParentNode): void {
  for (const template of within.querySelectorAll("template")) settle(template.content);
  for (const script of within.querySelectorAll("script")) if (script.namespaceURI !== "http://www.w3.org/1999/xhtml") script.remove();
  for (const element of within.querySelectorAll("noscript")) element.textContent = element.innerHTML;
}

function parse(element: Element, { html }: RenderedComponent, names: ReadonlySet<string>, component: string): Element {
  if (html.includes(`>${headToken}`)) throw new Error(`\`${component}\` writes a whole document, which has no place in an element. Mount the component inside it.`);
  const holder = element.ownerDocument.implementation.createHTMLDocument("").createElementNS(element.namespaceURI, element.localName);
  holder.innerHTML = html;
  settle(holder);
  const found = new Set(holesIn(holder).map((hole) => hole.getAttribute("data-h")));
  const lost = [...names].find((name) => !found.has(name));
  if (lost !== undefined) throw new Error(`The hole \`${lost}\` in \`${component}\` stands where the HTML parser drops its element. Give it a \`tag\` that may stand there.`);
  return holder;
}

/**
 * Shows a component of a built library in an element of the page, as an editor needs it.
 *
 * Build the library with `library: { mount: true }`. `library` is its `stato-library.json`. An error in the component rejects.
 *
 * More: `npx statosphere guide editor`.
 *
 * @example
 * ```ts
 * const block = await mount(library, canvas, Text, { text: "Hello" }, { assets: "/blocks/" });
 * await block.update({ text: "Goodbye" });
 * ```
 */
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
  const { baseURI } = document.defaultView?.document ?? window.document;
  const urlOf = (file: string): string => new URL(assets + urlOfFile(file), baseURI).href;
  const chunks = chunksIn(document, { frame: urlOf(files.frame), chunkOf: (id) => urlOf(files.chunks[id] as string) });

  const roots = createRoots({
    view: () => (document.defaultView ?? window) as Window & typeof globalThis,
    strategies: () => library.load,
    isReady: (id) => isPlace(id) || chunks.isReady(id),
    fetch: async (id) => (isPlace(id) ? undefined : chunks.fetch(id)),
    within: () => element,
    holds: (root) => element.contains(root) && !isInHole(element, root),
    start(root, id) {
      if (isPlace(id)) root.setAttribute("data-enhanced", "");
      const stop = chunks.start(id, root);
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
  count += 1;
  const idPrefix = `s${count}_`;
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
    } catch (error) {
      if (!(error instanceof Lost)) reportError(error);
      roots.dispose();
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
    roots.dispose();
    if (last !== undefined) element.replaceChildren();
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
      if (!disposed) await render(next);
    },
    dispose,
  };
}
