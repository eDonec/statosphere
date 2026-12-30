import { expect, test } from "@playwright/test";
import type { Binding, BindingTarget } from "../../src/compiler/analyse/model.ts";
import { bindingStatement } from "../../src/compiler/emit-client/bindings.ts";
import { safeUrl } from "../../src/client/safe-url.ts";
import { $a, $url } from "../../src/render/attributes.ts";

type Shape = Binding["shape"];
type Compare = "attribute" | "style" | "text";

interface Row {
  name: string;
  target: BindingTarget;
  shapes: readonly Shape[];
  tag: string;
  html: boolean;
  attribute: string;
  compare: Compare;
  value?: (v: string) => string;
  server?: (v: unknown) => string;
  more?: readonly unknown[];
}

const urls = ["/a/?b=1&c=2", "javascript:alert(1)", " java\tscript:alert(1)", "data:image/png,x"];

const values: readonly unknown[] = [true, false, null, undefined, 0, 1, "", "x"];

const inShape: Record<Shape, (v: unknown) => boolean> = {
  boolean: (v) => typeof v === "boolean",
  number: (v) => typeof v === "number",
  string: (v) => typeof v === "string",
  general: () => true,
};

const rows: readonly Row[] = [
  { name: "hidden", target: { kind: "property", name: "hidden" }, shapes: ["boolean", "string", "number", "general"], tag: "p", html: true, attribute: "hidden", compare: "attribute", more: ["until-found", "Until-Found", "other"] },
  { name: "disabled", target: { kind: "property", name: "disabled" }, shapes: ["boolean"], tag: "button", html: true, attribute: "disabled", compare: "attribute" },
  { name: "tabindex", target: { kind: "property", name: "tabIndex" }, shapes: ["number"], tag: "div", html: true, attribute: "tabindex", compare: "attribute" },
  {
    name: "aria-* in ariaProperties",
    target: { kind: "aria", property: "ariaPressed" },
    shapes: ["boolean", "string", "number"],
    tag: "div",
    html: true,
    attribute: "aria-pressed",
    compare: "attribute",
  },
  { name: "aria-* in ariaProperties, general", target: { kind: "aria", property: "ariaLabel" }, shapes: ["general"], tag: "div", html: true, attribute: "aria-label", compare: "attribute" },
  { name: "booleanAttributes", target: { kind: "boolean", name: "open" }, shapes: ["boolean"], tag: "details", html: true, attribute: "open", compare: "attribute" },
  { name: "hidden, SVG", target: { kind: "boolean", name: "hidden" }, shapes: ["boolean", "string", "number", "general"], tag: "circle", html: false, attribute: "hidden", compare: "attribute", more: ["until-found", "Until-Found", "other"] },
  { name: "booleanAttributes, other", target: { kind: "boolean", name: "open" }, shapes: ["general"], tag: "details", html: true, attribute: "open", compare: "attribute" },
  { name: "class, HTML", target: { kind: "class", form: "string" }, shapes: ["string", "general"], tag: "p", html: true, attribute: "class", compare: "attribute" },
  { name: "class, SVG", target: { kind: "class", form: "string" }, shapes: ["string", "general"], tag: "circle", html: false, attribute: "class", compare: "attribute" },
  {
    name: "class, array literal",
    target: { kind: "class", form: "literal", entries: [] },
    shapes: ["general"],
    tag: "p",
    html: true,
    attribute: "class",
    compare: "attribute",
    value: (v) => `["tab", (${v}) && "on"].filter(Boolean).join(" ")`,
    server: (v) => $a("class", ["tab", v && "on"]),
  },
  {
    name: "class, object literal",
    target: { kind: "class", form: "literal", entries: [] },
    shapes: ["general"],
    tag: "p",
    html: true,
    attribute: "class",
    compare: "attribute",
    value: (v) => `[(${v}) && "on"].filter(Boolean).join(" ")`,
    server: (v) => $a("class", { on: v }),
  },
  { name: "style", target: { kind: "style", form: "string" }, shapes: ["string", "general"], tag: "p", html: true, attribute: "style", compare: "style" },
  {
    name: "style, object literal",
    target: { kind: "style", form: "literal", property: "width" },
    shapes: ["string", "number", "general"],
    tag: "p",
    html: true,
    attribute: "style",
    compare: "style",
    server: (v) => $a("style", { width: v }),
  },
  { name: "data-*, boolean", target: { kind: "attribute", name: "data-x" }, shapes: ["boolean"], tag: "p", html: true, attribute: "data-x", compare: "attribute" },
  { name: "data-*, string or number", target: { kind: "attribute", name: "data-x" }, shapes: ["string", "number"], tag: "p", html: true, attribute: "data-x", compare: "attribute" },
  { name: "data-*, general", target: { kind: "attribute", name: "data-x" }, shapes: ["general"], tag: "p", html: true, attribute: "data-x", compare: "attribute" },
  { name: "aria-* not in ariaProperties", target: { kind: "attribute", name: "aria-controls" }, shapes: ["boolean", "string", "number", "general"], tag: "p", html: true, attribute: "aria-controls", compare: "attribute" },
  { name: "any other name, general", target: { kind: "attribute", name: "title" }, shapes: ["general"], tag: "p", html: true, attribute: "title", compare: "attribute" },
  { name: "a URL attribute", target: { kind: "url", name: "href", media: false }, shapes: ["boolean", "string", "number", "general"], tag: "a", html: true, attribute: "href", compare: "attribute", more: urls, server: (v) => $url("href", v, "a") },
  { name: "a URL attribute, media", target: { kind: "url", name: "src", media: true }, shapes: ["string", "general"], tag: "img", html: true, attribute: "src", compare: "attribute", more: urls, server: (v) => $url("src", v, "img") },
  { name: "text", target: { kind: "text" }, shapes: ["string", "number"], tag: "p", html: true, attribute: "", compare: "text" },
  { name: "text in an edited element", target: { kind: "text", edited: true }, shapes: ["string", "number"], tag: "p", html: true, attribute: "", compare: "text" },
];

const literal = (v: unknown): string => (v === undefined ? "undefined" : JSON.stringify(v));

interface PageElement {
  textContent: string | null;
  style: { cssText: string };
  firstElementChild: PageElement | null;
  getAttribute(name: string): string | null;
  remove(): void;
}

interface PageDocument {
  body: { append(element: PageElement): void };
  createElement(tag: string): PageElement & { innerHTML: string; content: PageElement };
  createElementNS(namespace: string, tag: string): PageElement;
}

interface Case {
  shape: Shape;
  value: string;
  statement: string;
  server: string;
  text: string;
}

function casesOf(row: Row): Case[] {
  return row.shapes.flatMap((shape) =>
    [...values, ...(row.more ?? [])].filter(inShape[shape]).map((v) => {
      const value = literal(v);
      const written = row.value === undefined ? value : row.value(value);
      return {
        shape,
        value,
        statement: bindingStatement(row.target, shape, row.html, "el", written),
        server: row.server === undefined ? (row.compare === "text" ? "" : $a(row.attribute, v)) : row.server(v),
        text: String(v),
      };
    }),
  );
}

for (const row of rows) {
  test(`the binding statement for ${row.name} matches what the server writes`, async ({ page }) => {
    await page.setContent("<!doctype html><title>parity</title><body></body>");
    const cases = casesOf(row);
    const results = await page.evaluate(
      ({ row, cases, helper }) => {
        const safeUrl = new Function(`return ${helper}`)();
        const svg = "http://www.w3.org/2000/svg";
        const document = (globalThis as unknown as { document: PageDocument }).document;
        const read = (el: PageElement): string | null => {
          if (row.compare === "text") return el.textContent;
          if (row.compare === "style") return el.style.cssText;
          return el.getAttribute(row.attribute);
        };
        return cases.map((c) => {
          const el = row.html ? document.createElement(row.tag) : document.createElementNS(svg, row.tag);
          document.body.append(el);
          new Function("el", "$safeUrl", `${c.statement};`)(el, safeUrl);
          const template = document.createElement("template");
          template.innerHTML = row.html ? `<${row.tag}${c.server}></${row.tag}>` : `<svg><${row.tag}${c.server}></${row.tag}></svg>`;
          const parsed = row.html ? template.content.firstElementChild : (template.content.firstElementChild?.firstElementChild ?? null);
          const expected = row.compare === "text" ? c.text : parsed === null ? "missing" : read(parsed);
          el.remove();
          return { shape: c.shape, value: c.value, statement: c.statement, client: read(el), server: expected };
        });
      },
      { row: { tag: row.tag, html: row.html, attribute: row.attribute, compare: row.compare }, cases, helper: safeUrl.toString() },
    );
    expect(results.length).toBeGreaterThan(0);
    for (const result of results) {
      expect(result.client, `${result.statement} with ${result.value} (${result.shape})`).toBe(result.server);
    }
  });
}
