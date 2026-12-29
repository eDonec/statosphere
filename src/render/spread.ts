import { isUrlAttribute, newlineEaters, rawTextElements, spreadProblem, valueElements, voidElements, writesFalse } from "../compiler/html-tables.ts";
import ss1210 from "../compiler/diagnostics/ss1210.ts";
import { $a, $u } from "./attributes.ts";
import { $use } from "./behaviour.ts";
import { type RenderContext, reportOnce } from "./context.ts";
import { $select, $textarea } from "./controls.ts";
import { $given, refuseFunction } from "./handlers.ts";
import { $nl, $t, join, type Part, write } from "./html.ts";
import { $d, type Island } from "./serialize.ts";

type Given = Readonly<Record<string, unknown>>;

function refuse(tag: string, name: string, reason: string, file: string, position: string): never {
  throw new Error(`${file}:${position}: The spread on this \`<${tag}>\` holds ${name === "children" ? "" : "the attribute "}\`${name}\`. ${reason}.`);
}

// The object of a spread, which must not hold an attribute that the browser writes from the state before it.
export function $without(given: Given | null | undefined, tag: string, names: readonly string[], file: string, position: string): Given | null | undefined {
  const lower = names.map((name) => name.toLowerCase());
  const found = Object.keys(given ?? {}).find((name) => lower.includes(name.toLowerCase()));
  if (found !== undefined) refuse(tag, found, "The element binds that attribute to state before the spread, and the browser would write it over this value. Write the attribute after the spread, or leave it out of the object", file, position);
  return given;
}

export function $s(tag: string, given: Given, ctx: RenderContext, file: string, start: number, position: string, own?: Own): string {
  let text = "";
  let cased: Set<string> | undefined;
  let behaviour: string | undefined;
  for (const name of Object.keys(given)) {
    const value = given[name];
    if (value === null || value === undefined || name === "children" || name === "key" || (name === "value" && valueElements.has(tag))) continue;
    if (value === false && !writesFalse(name)) continue;
    if (value === $given) continue;
    if (name === "use") {
      behaviour = $use(ctx, value, file, start, position, own?.load, own?.root);
      continue;
    }
    if (/^on/i.test(name) && typeof value === "function") refuseFunction(name, file, position);
    const reason = spreadProblem(name);
    if (reason !== undefined) refuse(tag, name, reason, file, position);
    const lower = name.toLowerCase();
    if (lower !== name) {
      if (Object.hasOwn(given, lower) || cased?.has(lower) === true) refuse(tag, name, `The element has \`${lower}\` too, which is the same attribute in HTML`, file, position);
      cased = (cased ?? new Set()).add(lower);
    }
    text += isUrlAttribute(lower, tag) ? $u(lower, value, ctx, file, start, tag) : $a(name, value);
  }
  if (behaviour === undefined && own?.load !== undefined && own.load !== "eager") {
    const at = own?.loadAt ?? start;
    reportOnce(ctx, { code: ss1210.code, severity: ss1210.severity, file, start: at, end: at, message: ss1210.message(tag, "spread"), fix: ss1210.fix(tag, "spread") });
  }
  for (const part of [own?.later ?? ""].flat()) text += write(part, ctx);
  return text + (behaviour ?? "");
}

interface Own {
  data?: Island;
  value?: unknown;
  before?: string;
  // Whether the element is the root of a live component, and the strategy written beside the spread.
  root?: boolean;
  load?: string | undefined;
  loadAt?: number;
  // The attributes written after the spread.
  later?: string | readonly Part[];
  children?: unknown;
}

function contentOf(tag: string, children: Part, own: Own | undefined, value: unknown): Part {
  if (value !== undefined && value !== null) return tag === "select" ? $select(value, children) : $textarea(value);
  if (own?.before !== undefined) return join([own.before, children]);
  return newlineEaters.has(tag) ? $nl(children) : children;
}

// An element with no children written on it takes those of the spread.
export function $w(tag: string, given: Given, ctx: RenderContext, file: string, start: number, position: string, own: Own | undefined, ...after: readonly Part[]): Part {
  const written = own?.children;
  const children = $t(written ?? given.children);
  const value = own !== undefined && "value" in own ? own.value : valueElements.has(tag) ? given.value : undefined;
  if (written === undefined && children !== "" && (voidElements.has(tag) || rawTextElements.has(tag))) {
    refuse(tag, "children", voidElements.has(tag) ? "This element has no children" : "Its text is written inside it", file, position);
  }
  if (tag === "textarea" && children !== "" && ((own !== undefined && "value" in own) || (value !== undefined && value !== null))) {
    refuse(tag, written === undefined ? "children" : "value", "A `<textarea>` takes its text from `value` or from its children, not from both", file, position);
  }
  const inner = contentOf(tag, children, own, value);
  return join([$s(tag, given, ctx, file, start, position, own), ...after, ">", own?.data === undefined ? inner : $d(own.data, inner)]);
}
