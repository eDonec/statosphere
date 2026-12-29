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
    const isWaiting = (at: HTMLElement): boolean => {
      const own = at.dataset.l ?? "eager";
      if (own.startsWith("interact") || (own.startsWith("media:") && !matchMedia(own.slice(6)).matches) || (own === "visible" && at.getClientRects().length === 0)) return true;
      return (at.dataset.w ?? "").split(" ").some((id) => {
        const around = id === "" ? undefined : at.parentElement?.closest<HTMLElement>(`[data-c="${id}"]`);
        return around !== null && around !== undefined && !around.hasAttribute("data-enhanced") && isWaiting(around);
      });
    };
    const waits = isWaiting(root);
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

export const shown = async (): Promise<void> => {
  const frame = (): Promise<unknown> => new Promise((done) => requestAnimationFrame(done));
  await frame();
  await frame();
  const short = document.getAnimations().filter(({ playState, timeline, effect, currentTime, playbackRate }) => {
    const end = effect?.getComputedTiming().endTime;
    return playState === "running" && timeline === document.timeline && typeof end === "number" && (end - Number(currentTime)) / Math.abs(playbackRate) <= 1000;
  });
  if (short.length === 0) return;
  await Promise.all(short.map(({ finished }) => finished.catch(() => {})));
  await frame();
};

export interface Met {
  tag: string;
  visible: boolean;
  disabled: boolean;
  inner: boolean;
}

export const meet = (element: Element): Met => {
  const tagOf = (one: Element): string => /^<[^>]*>/.exec((one.cloneNode(false) as Element).outerHTML)?.[0].slice(0, 200) ?? "";
  const { width, height } = element.getBoundingClientRect();
  const root = element.getRootNode();
  const around = element.parentElement?.closest("[id], [class], [aria-label], nav, header, footer, main, form, dialog");
  return {
    tag: `${tagOf(element)}${around === null || around === undefined || around === document.body ? "" : ` in ${tagOf(around)}`}`,
    visible: width > 0 && height > 0 && element.checkVisibility({ visibilityProperty: true }),
    disabled: element.matches(":disabled"),
    inner: root instanceof ShadowRoot && root.host.matches("input, select, textarea"),
  };
};

export const startsAround = (element: Element, touched: boolean): boolean => {
  for (let root = element.closest<HTMLElement>("[data-c]:not([data-enhanced])"); root !== null; root = root.parentElement?.closest<HTMLElement>("[data-c]:not([data-enhanced])") ?? null) {
    const load = root.dataset.l ?? "eager";
    if (root.dataset.w !== undefined && !load.startsWith("interact")) continue;
    if (load.startsWith("interact") ? touched && load === "interact" : !load.startsWith("media:") || matchMedia(load.slice(6)).matches) return true;
  }
  if (!touched) return false;
  const byId = [...document.querySelectorAll<HTMLElement>('[data-l^="interact:"]:not([data-enhanced])')].map((root) => document.getElementById(root.dataset.l?.slice(9) ?? ""));
  return byId.some((trigger) => trigger?.contains(element) === true);
};

export const aim = (element: Element, quads: readonly (readonly number[])[]): { x: number; y: number; cover?: string } | undefined => {
  const boxes = quads.map((quad) => {
    const xs = quad.filter((_, index) => index % 2 === 0);
    const ys = quad.filter((_, index) => index % 2 === 1);
    return { left: Math.max(0, Math.min(...xs)), right: Math.min(innerWidth, Math.max(...xs)), top: Math.max(0, Math.min(...ys)), bottom: Math.min(innerHeight, Math.max(...ys)) };
  });
  const box = boxes.find(({ left, right, top, bottom }) => right > left && bottom > top);
  if (box === undefined) return undefined;
  const x = (box.left + box.right) / 2;
  const y = (box.top + box.bottom) / 2;
  let hit = document.elementFromPoint(x, y);
  for (let inner = hit?.shadowRoot?.elementFromPoint(x, y); inner && inner !== hit; inner = hit.shadowRoot?.elementFromPoint(x, y)) hit = inner;
  if (hit === null || element.contains(hit) || hit.closest("label")?.control === element) return { x, y };
  return { x, y, cover: /^<[^>]*>/.exec((hit.cloneNode(false) as Element).outerHTML)?.[0].slice(0, 200) ?? "" };
};

export const labelOf = (element: Element): Element | null => ("labels" in element ? ((element.labels as NodeListOf<Element> | null)?.[0] ?? null) : null);

export const takeFocus = (element: HTMLElement): boolean => {
  element.focus();
  const { activeElement } = element.getRootNode() as Document | ShadowRoot;
  return activeElement === element || element.contains(activeElement);
};

export const setField = (element: HTMLElement, value: string): "type" | "done" | { problem: string } => {
  const changed = (): "done" => {
    element.dispatchEvent(new Event("input", { bubbles: true, composed: true }));
    element.dispatchEvent(new Event("change", { bubbles: true }));
    return "done";
  };
  if (element instanceof HTMLSelectElement) {
    const options = [...element.options];
    const texts = options.map((option) => option.label.trim());
    const option = options.find((one) => one.value === value) ?? options.find((_, index) => texts[index] === value.trim());
    if (option === undefined) return { problem: `has no option "${value}". It has: ${texts.join(", ")}` };
    if (option.matches(":disabled")) return { problem: `has the option "${value}", which is disabled` };
    for (const one of options) one.selected = one === option;
    return changed();
  }
  if (element.isContentEditable) {
    getSelection()?.selectAllChildren(element);
    return "type";
  }
  if (!(element instanceof HTMLInputElement) && !(element instanceof HTMLTextAreaElement)) return { problem: "is not a field that takes a text" };
  if (element.type === "checkbox" || element.type === "radio") return { problem: "is set with click" };
  if (element.type === "file") return { problem: "takes a file, which a visit cannot choose. Set its `files` from a DataTransfer with run" };
  if (["button", "submit", "reset", "image"].includes(element.type)) return { problem: "is a button. Use click" };
  if (element.readOnly) return { problem: "is read-only" };
  const forms: Record<string, string> = { date: "2026-12-31", time: "23:59", "datetime-local": "2026-12-31T23:59", month: "2026-12", week: "2026-W53", color: "#ff0000", range: "a number" };
  const form = forms[element.type];
  if (form === undefined) {
    element.select();
    return "type";
  }
  const before = element.value;
  element.value = value;
  const same = element.type === "range" ? Number(element.value) === Number(value) : element.type === "color" ? element.value === value.toLowerCase() : element.value.startsWith(value) && (value === "") === (element.value === "");
  if (same) return changed();
  const became = element.value;
  element.value = before;
  return { problem: `does not take "${value}"${became === "" ? "" : `, which becomes "${became}"`}. It takes a value such as ${form}` };
};

export const textOfPage = (element: Element | null): string => {
  const from = element ?? document.body;
  // biome-ignore lint/performance/useDomNodeTextContent: a visit reads what is shown.
  return from.checkVisibility({ visibilityProperty: true }) ? ((from as HTMLElement).innerText ?? from.textContent).trim() : "";
};

export const address = (): string => location.href;

export const store = (local: Readonly<Record<string, string>>, session: Readonly<Record<string, string>>): void => {
  for (const [key, value] of Object.entries(local)) localStorage.setItem(key, value);
  for (const [key, value] of Object.entries(session)) sessionStorage.setItem(key, value);
};

export const call = async (fn: (...args: unknown[]) => unknown, args: readonly unknown[]): Promise<{ value?: unknown; element?: boolean }> => {
  const value = await fn(...args);
  return value instanceof Node ? { element: true } : { value };
};
