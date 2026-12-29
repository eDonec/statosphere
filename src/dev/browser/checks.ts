import { addWarning, dropWarnings } from "./overlay.ts";

const sent = new Set<string>();
const frozen = new WeakSet<object>();

function report(code: string, component: string, index: number, values: readonly string[]): void {
  const key = `${code} ${component} ${index}`;
  if (sent.has(key)) return;
  sent.add(key);
  const body = JSON.stringify({ code, component, index, values });
  void fetch(new URL("report", import.meta.url), { method: "POST", body }).then(async (response) => {
    if (!response.ok) return;
    const text = await response.text();
    console.warn(text);
    addWarning(component, text);
  });
}

export function forgetReports(component: string): void {
  dropWarnings(component);
  for (const key of sent) if (key.split(" ")[1] === component) sent.delete(key);
}

function freeze(value: unknown): void {
  if (typeof value !== "object" || value === null || frozen.has(value)) return;
  const prototype = Object.getPrototypeOf(value);
  if (!Array.isArray(value) && prototype !== Object.prototype && prototype !== null) return;
  frozen.add(value);
  Object.freeze(value);
  for (const inner of Object.values(value)) freeze(inner);
}

export function $freeze(values: readonly unknown[]): void {
  for (const value of values) freeze(value);
}

export function $find(component: string, elements: readonly (readonly [marker: number, element: Element | null | undefined])[]): void {
  for (const [marker, element] of elements) if (element == null) report("SS4004", component, marker, []);
}

export function $shown(element: HTMLElement | null, component: string, binding: number): void {
  if (element?.hidden !== true || !element.isConnected) return;
  const { display } = getComputedStyle(element);
  if (display !== "none") report("SS4003", component, binding, [display]);
}

export function $keys(component: string, list: number, keys: readonly unknown[]): void {
  const seen = new Set<string>();
  for (const key of keys) {
    const text = String(key);
    if (key == null || seen.has(text)) {
      report("SS4005", component, list, [key == null ? text : JSON.stringify(text)]);
      return;
    }
    seen.add(text);
  }
}

export function $signal(component: string, resource: number, signal: AbortSignal): { readonly signal: AbortSignal } {
  let read = false;
  queueMicrotask(() => {
    if (!read) report("SS4006", component, resource, []);
  });
  return {
    get signal() {
      read = true;
      return signal;
    },
  };
}

const maxPasses = 100;

// True when the flush of a component has run its hundredth pass and must end.
export function $loop(component: string, pass: number, effect: number | undefined): boolean {
  if (pass < maxPasses) return false;
  report("SS4002", component, effect ?? 0, []);
  return true;
}

type Styled = Element & { style?: CSSStyleDeclaration };

function attributeOf(element: Styled, name: string): string {
  if (name === "style") return element.style?.cssText ?? element.getAttribute(name) ?? "";
  const value = element.getAttribute(name);
  if (name === "class") return value ?? "";
  return value === null ? "(no attribute)" : value;
}

// What a copy holds until a text is written in it.
const unwritten = "\uFFFF";

type Control = HTMLInputElement | HTMLTextAreaElement;
const isControl = (element: Element): element is Control => element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement;

const nodeAt = { first: "firstChild", last: "lastChild", after: "nextSibling", before: "previousSibling" } as const;

function sameText(element: Element, component: string, binding: number, write: (copy: Element) => void, place: keyof typeof nodeAt): void {
  const around = document.createElement("div");
  const copy = place === "first" || place === "last" ? around : document.createElement("i");
  if (copy !== around) around.append(" ", copy);
  around.append(" ");
  try {
    write(copy);
  } catch {
    return;
  }
  const node = element[nodeAt[place]];
  const [before, after] = [node?.nodeType === Node.TEXT_NODE ? (node.nodeValue ?? "") : "", copy[nodeAt[place]]?.textContent ?? ""];
  if (before !== after) report("SS4001", component, binding, [before, after]);
}

export function $same(element: Element | null, component: string, binding: number, write: (copy: Element) => void, place?: keyof typeof nodeAt): void {
  if (element === null) return;
  if (place !== undefined) {
    sameText(element, component, binding, write, place);
    return;
  }
  const server = element.cloneNode(false) as Element;
  const copy = element.cloneNode(false) as Element;
  const inside = document.createTextNode(unwritten);
  let value = "";
  let checked = false;
  try {
    copy.append(inside);
    if (isControl(copy) && isControl(server) && isControl(element) && element.type !== "file") {
      server.value = element.defaultValue;
      copy.value = element.defaultValue;
      value = copy.value;
    }
    if (copy instanceof HTMLInputElement && element instanceof HTMLInputElement) {
      copy.checked = element.defaultChecked;
      checked = copy.checked;
    }
    write(copy);
  } catch {
    return;
  }
  const differ = (before: string, after: string): void => {
    if (before !== after) report("SS4001", component, binding, [before, after]);
  };
  if (copy.textContent !== unwritten) {
    differ(element.textContent ?? "", copy.textContent ?? "");
    return;
  }
  for (const name of new Set([...server.getAttributeNames(), ...copy.getAttributeNames()])) differ(attributeOf(server, name), attributeOf(copy, name));
  if (isControl(copy) && copy.type !== "file") differ(value, copy.value);
  if (copy instanceof HTMLInputElement) differ(String(checked), String(copy.checked));
}
