import { isUrlAttribute, newlineEaters, rawTextElements, spreadProblem, valueElements, voidElements, writesFalse } from "../compiler/html-tables.ts";
import ss1210 from "../compiler/diagnostics/ss1210.ts";
import { $a, $u, $url } from "./attributes.ts";
import { $use } from "./behaviour.ts";
import { type RenderContext, reportOnce } from "./context.ts";
import { $select, $textarea } from "./controls.ts";
import { $given, refuseFunction } from "./handlers.ts";
import { $nl, $t, type HeldName, join, type Part, write } from "./html.ts";
import { adderOf, followsState, placeOfLink } from "./slot.ts";
import { $d, type Island } from "./serialize.ts";
import { Refusal } from "./refusal.ts";

type Given = Readonly<Record<string, unknown>>;

// What an element given as a prop has of its own, which `<Slot>` alone writes.
const isOfGiven = (name: string): boolean => /^[^/]+\/[\w$/-]+$/.test(name);

function refuse(tag: string, name: string, reason: string, file: string, position: string, held = false): never {
  throw new Refusal(`${file}:${position}: ${held ? `This tag is written as \`<${tag}>\` and is given` : `The spread on this \`<${tag}>\` holds`} ${name === "children" ? "" : "the attribute "}\`${name}\`. ${reason}.`);
}

// The object of a spread, which must not hold an attribute that the browser writes from the state before it.
export function $without(given: Given | null | undefined, tag: string, names: readonly string[], file: string, position: string, part?: string): Given | null | undefined {
  const lower = names.map((name) => name.toLowerCase());
  const found = Object.keys(given ?? {}).find((name) => lower.includes(name.toLowerCase()));
  if (found !== undefined && part !== undefined) {
    const from = adderOf(given ?? {}, found);
    throw new Refusal(`${file}:${position}: \`${part}\` is given the attribute \`${found}\`${from === undefined ? "" : ` by the \`<Slot>\` in ${from}`}. Its \`<${tag}>\` takes that attribute from state, written before the spread, and the browser would write the state over the given value. Leave \`${found}\` out ${from === undefined ? `where \`<${part}>\` is used` : `on that \`<Slot>\``}, or write it after the spread in \`${part}\`.`);
  }
  if (found !== undefined) refuse(tag, found, "The element binds that attribute to state before the spread, and the browser would write it over this value. Write the attribute after the spread, or leave it out of the object", file, position);
  return given;
}

export function $s(tag: string, given: Given, ctx: RenderContext, file: string, start: number, position: string, own?: Own): string {
  let text = "";
  let cased: Set<string> | undefined;
  let behaviour: string | undefined;
  for (const name of Object.keys(given)) {
    const value = given[name];
    if (value === null || value === undefined || name === "children" || name === "key" || isOfGiven(name) || (name === "value" && valueElements.has(tag))) continue;
    if (value === false && !writesFalse(name)) continue;
    if (value === $given) continue;
    if (name === "use") {
      behaviour = $use(ctx, value, file, start, position, own?.load, own?.root);
      continue;
    }
    if (/^on/i.test(name) && typeof value === "function") refuseFunction(name, file, start);
    const reason = spreadProblem(name);
    if (reason !== undefined) refuse(tag, name, reason, file, position, own?.held);
    const lower = name.toLowerCase();
    if (lower !== name) {
      if (Object.hasOwn(given, lower) || cased?.has(lower) === true) refuse(tag, name, `The element has \`${lower}\` too, which is the same attribute in HTML`, file, position, own?.held);
      cased = (cased ?? new Set()).add(lower);
    }
    if (typeof value === "function") refuse(tag, name, "An attribute is a text, and this is a function. Take it out of the object, or call it and give what it returns", file, position, own?.held);
    const place = placeOfLink(given, lower);
    text += !isUrlAttribute(lower, tag) ? $a(name, value) : followsState(given, lower) ? $url(lower, value, tag) : $u(lower, value, ctx, place?.file ?? file, place?.start ?? start, tag);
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
  // The element is written for a tag that holds its name, so the author wrote no spread.
  held?: true;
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
    refuse(tag, "children", voidElements.has(tag) ? "This element has no children" : "Its text is written inside it", file, position, own?.held);
  }
  if (tag === "textarea" && children !== "" && ((own !== undefined && "value" in own) || (value !== undefined && value !== null))) {
    refuse(tag, written === undefined ? "children" : "value", "A `<textarea>` takes its text from `value` or from its children, not from both", file, position, own?.held);
  }
  const inner = contentOf(tag, children, own, value);
  return join([$s(tag, given, ctx, file, start, position, own), ...after, ">", own?.data === undefined ? inner : $d(own.data, inner)]);
}

// The element that a tag names where the build alone knows that it holds a name.
export function $tag({ name: tag, file, start, position }: HeldName, props: Given, ctx: RenderContext): Part {
  return join([`<${tag}`, $w(tag, props, ctx, file, start, position, { held: true }), voidElements.has(tag) ? "" : `</${tag}>`]);
}
