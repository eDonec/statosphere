export type Attach = (root: Element) => unknown;

// What the script of a library offers in the window it runs in.
export interface Frame {
  load(url: string): Promise<{ default: Attach }>;
  attach(attach: Attach, root: Element): () => void;
}

export const frameKey: unique symbol = Symbol.for("statosphere.mount") as never;

export const frameName = (url: string): string => new URL(url).pathname.split("/").at(-1) as string;

export interface Chunks {
  isReady(id: string): boolean;
  fetch(id: string): Promise<void>;
  start(id: string, root: Element): (() => void) | undefined;
}

export interface ChunkUrls {
  frame: string;
  chunkOf(id: string): string;
}

const chunksOf = new WeakMap<Document, Map<string, Chunks>>();

function loadFrame(document: Document, url: string): Promise<Frame> {
  if (document.defaultView === null) return Promise.reject(new Error("A live component is mounted in an element with no window, such as a hole in a branch that is hidden, so it does not run there. `renderPage` refuses it too."));
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.type = "module";
    script.src = url;
    const failed = (why: string): void => reject(new Error(`The script ${url} of a library ${why}, so its live components do not run in this document.`));
    script.addEventListener("load", () => {
      const frame = (document.defaultView as unknown as { [frameKey]?: Map<string, Frame> } | null)?.[frameKey]?.get(frameName(url));
      script.remove();
      if (frame === undefined) failed("is not the one its manifest names");
      else resolve(frame);
    });
    script.addEventListener("error", () => {
      script.remove();
      failed("could not be loaded");
    });
    (document.head ?? document.documentElement).append(script);
  });
}

export function chunksIn(document: Document, { frame: url, chunkOf }: ChunkUrls): Chunks {
  const known = chunksOf.get(document) ?? new Map<string, Chunks>();
  chunksOf.set(document, known);
  const found = known.get(url);
  if (found !== undefined) return found;
  const attaches = new Map<string, Attach>();
  let loading: Promise<Frame> | undefined;
  let frame: Frame | undefined;
  const chunks: Chunks = {
    isReady: (id) => attaches.has(id),
    async fetch(id) {
      if (attaches.has(id)) return;
      loading ??= loadFrame(document, url);
      try {
        frame = await loading;
      } catch (error) {
        loading = undefined;
        throw error;
      }
      attaches.set(id, (await frame.load(chunkOf(id))).default);
    },
    start(id, root) {
      const attach = attaches.get(id);
      return attach === undefined ? undefined : frame?.attach(attach, root);
    },
  };
  known.set(url, chunks);
  return chunks;
}
