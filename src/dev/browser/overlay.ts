export interface ShownError {
  title: string;
  text: string;
}

const style = `
:host { all: initial; }
section { font: 13px/1.5 ui-monospace, Consolas, monospace; color: #f4f4f5; background: #18181b; box-sizing: border-box; }
.errors { position: fixed; inset: 0; z-index: 2147483647; overflow: auto; padding: 32px; }
.warnings { position: fixed; right: 12px; bottom: 12px; z-index: 2147483646; max-width: min(640px, 90vw); max-height: 40vh; overflow: auto; padding: 12px 16px; border-left: 4px solid #facc15; }
.label { position: absolute; z-index: 2147483645; padding: 2px 6px; font-size: 11px; background: #1e3a8a; white-space: pre; }
h2 { margin: 0 0 8px; font: inherit; font-weight: 700; color: #fca5a5; }
.warnings h2 { color: #facc15; }
pre { margin: 0 0 24px; font: inherit; white-space: pre-wrap; }
button { float: right; font: inherit; color: inherit; background: #3f3f46; border: 0; padding: 4px 10px; cursor: pointer; }
`;

let shadow: ShadowRoot | undefined;
let warnings: readonly { component: string; text: string }[] = [];

function root(): ShadowRoot {
  if (shadow === undefined) {
    const host = document.createElement("stato-overlay");
    shadow = host.attachShadow({ mode: "open" });
    const sheet = document.createElement("style");
    sheet.textContent = style;
    shadow.append(sheet);
    document.documentElement.append(host);
  }
  return shadow;
}

function make<K extends keyof HTMLElementTagNameMap>(tag: K, text: string): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  element.textContent = text;
  return element;
}

function panel(name: string, children: readonly Node[], onClose: () => void): void {
  shadow?.querySelector(`.${name}`)?.remove();
  if (children.length === 0) return;
  const section = document.createElement("section");
  section.className = name;
  const close = make("button", "Close");
  close.addEventListener("click", () => {
    section.remove();
    onClose();
  });
  section.append(close, ...children);
  root().append(section);
}

export function showErrors(errors: readonly ShownError[]): void {
  panel(
    "errors",
    errors.flatMap(({ title, text }) => [make("h2", title), make("pre", text)]),
    () => undefined,
  );
}

function showWarnings(shown: typeof warnings): void {
  warnings = shown;
  const title = shown.length === 0 ? [] : [make("h2", "Dev checks")];
  panel("warnings", [...title, ...shown.map(({ text }) => make("pre", text))], () => {
    warnings = [];
  });
}

export function addWarning(component: string, text: string): void {
  showWarnings([...warnings, { component, text }]);
}

export function dropWarnings(component: string): void {
  showWarnings(warnings.filter((warning) => warning.component !== component));
}

export function showLabels(labels: readonly { element: Element; text: string }[]): void {
  for (const old of shadow?.querySelectorAll(".label") ?? []) old.remove();
  for (const { element, text } of labels) {
    const label = make("section", text);
    label.className = "label";
    const box = element.getBoundingClientRect();
    label.style.left = `${box.left + scrollX}px`;
    label.style.top = `${box.top + scrollY}px`;
    root().append(label);
  }
}
