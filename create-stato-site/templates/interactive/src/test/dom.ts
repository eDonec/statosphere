import { JSDOM } from "jsdom";

const { window } = new JSDOM("", { url: "https://example.com/" });
Object.assign(globalThis, { window, document: window.document, localStorage: window.localStorage, Element: window.Element, Event: window.Event, InputEvent: window.InputEvent, reportError: console.error, addEventListener: window.addEventListener.bind(window) });

export function show(html: string): HTMLElement {
  document.body.innerHTML = html;
  return document.body.firstElementChild as HTMLElement;
}

export function find<T extends HTMLElement = HTMLElement>(root: Element, selector: string): T {
  const element = root.querySelector<T>(selector);
  if (element === null) throw new Error(`Nothing matches ${selector}.`);
  return element;
}

export function visible(root: Element, selector: string): string[] {
  return [...root.querySelectorAll(selector)].filter((element) => element.closest("[hidden]") === null).map((element) => element.textContent ?? "");
}

export function type(input: HTMLInputElement, value: string): void {
  input.value = value;
  input.dispatchEvent(new Event("input", { bubbles: true }));
}
