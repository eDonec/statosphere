import { isUrlAttribute, newlineEaters, rawTextElements, spreadProblem, voidElements, writesFalse } from "../compiler/html-tables.ts";
import { $a, $u } from "./attributes.ts";
import { fileOf, type RenderContext } from "./context.ts";
import { $select, $textarea } from "./controls.ts";
import { $given, refuseFunction } from "./handlers.ts";
import { $nl, $t, join, type Part } from "./html.ts";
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

export function $s(tag: string, given: Given, ctx: RenderContext, file: string, start: number, position: string): string {
  let text = "";
  let cased: Set<string> | undefined;
  for (const name of Object.keys(given)) {
    const value = given[name];
    if (value === null || value === undefined || name === "children" || name === "key") continue;
    if (value === false && !writesFalse(name)) continue;
    if (value === $given) continue;
    if (/^on/i.test(name) && typeof value === "function") refuseFunction(name, file, position);
    const reason = spreadProblem(tag, name);
    if (reason !== undefined) refuse(tag, name, reason, file, position);
    const lower = name.toLowerCase();
    if (lower !== name) {
      if (Object.hasOwn(given, lower) || cased?.has(lower) === true) refuse(tag, name, `The element has \`${lower}\` too, which is the same attribute in HTML`, file, position);
      cased = (cased ?? new Set()).add(lower);
    }
    text += isUrlAttribute(lower, tag) ? $u(lower, value, ctx, file, start, tag) : $a(name, value);
  }
  return text;
}

interface Own {
  data?: Island;
  value?: unknown;
  before?: string;
}

function contentOf(tag: string, children: Part, own: Own | undefined): Part {
  if (own !== undefined && "value" in own) return tag === "select" ? $select(own.value, children) : $textarea(own.value);
  if (own?.before !== undefined) return join([own.before, children]);
  return newlineEaters.has(tag) ? $nl(children) : children;
}

// An element with no children written on it takes those of the spread.
export function $w(tag: string, given: Given, ctx: RenderContext, file: string, start: number, position: string, own: Own | undefined, ...after: readonly Part[]): Part {
  const children = $t(given.children);
  if (children !== "" && (voidElements.has(tag) || rawTextElements.has(tag))) {
    refuse(tag, "children", voidElements.has(tag) ? "This element has no children" : "Its text is written inside it", file, position);
  }
  if (own !== undefined && "value" in own && tag === "textarea" && children !== "") {
    refuse(tag, "children", "A `<textarea>` takes its text from `value` or from its children, not from both", file, position);
  }
  const inner = contentOf(tag, children, own);
  return join([$s(tag, given, ctx, file, start, position), ...after, ">", own?.data === undefined ? inner : $d(own.data, inner)]);
}

// The element that a tag names where the build alone knows that it holds a name.
export function $tag(tag: string, props: Given, ctx: RenderContext): Part {
  const { value, ...rest } = props;
  const held = (tag === "select" || tag === "textarea") && value !== undefined;
  return join([`<${tag}`, $w(tag, held ? rest : props, ctx, fileOf(ctx), 0, "1", held ? { value } : undefined), voidElements.has(tag) ? "" : `</${tag}>`]);
}
