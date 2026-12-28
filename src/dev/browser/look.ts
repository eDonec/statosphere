export interface Unstarted {
  id: string;
  load: string;
  waits: boolean;
}

// `stato look` sends the text of each function to the page, so none uses anything from outside itself.
export const scrollThrough = async (): Promise<void> => {
  const page = document.scrollingElement ?? document.documentElement;
  const shown = (): Promise<unknown> => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
  for (let top = innerHeight, steps = 0; top < page.scrollHeight && steps < 60; top += innerHeight, steps += 1) {
    scrollTo({ top, behavior: "instant" });
    await shown();
  }
  scrollTo({ top: page.scrollHeight, behavior: "instant" });
  await shown();
  scrollTo({ top: 0, behavior: "instant" });
  await shown();
};

export const unstarted = (): Unstarted[] =>
  [...document.querySelectorAll<HTMLElement>("[data-c]:not([data-enhanced])")].map((root) => {
    const load = root.dataset.l ?? "eager";
    const waits = load === "interact" || (load.startsWith("media:") && !matchMedia(load.slice(6)).matches) || (load === "visible" && root.getClientRects().length === 0);
    return { id: root.dataset.c ?? "", load, waits };
  });

export const sticksOut = (): { page: number; element: string } | undefined => {
  const window = document.documentElement.clientWidth;
  const page = document.documentElement.scrollWidth;
  const clips = (element: Element): boolean => getComputedStyle(element).overflowX !== "visible";
  if (page <= window || clips(document.documentElement) || clips(document.body)) return undefined;
  const boxed = (element: Element): boolean => {
    for (let up = element.parentElement; up !== null && up !== document.body; up = up.parentElement) if (clips(up)) return true;
    return false;
  };
  const found = [...document.body.querySelectorAll("*")].find((element) => {
    const { right, width } = element.getBoundingClientRect();
    return width > 0 && right > window + 1 && !boxed(element);
  });
  const tag = found === undefined ? "" : (/^<[^>]*>/.exec((found.cloneNode(false) as Element).outerHTML)?.[0] ?? "");
  return { page, element: tag.length > 200 ? `${tag.slice(0, 200)}...` : tag };
};

export const pageSize = (): { width: number; height: number } => ({ width: document.documentElement.clientWidth, height: document.documentElement.scrollHeight });
