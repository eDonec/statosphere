import { classList, styleText } from "./attributes.ts";
import { BehaviourReference } from "./behaviour.ts";
import { type Html, map, type Part } from "./html.ts";

type Props = Readonly<Record<string, unknown>>;

interface SlotProps {
  // The element, a function that makes it, or a prop that holds either.
  of: unknown;
  [attribute: string]: unknown;
}

export function Slot(_props: SlotProps): Html {
  throw new Error("<Slot> is compiled away; it cannot be called as a function.");
}

// The element that a component writes where it is given none: its tag, and the attributes that `<Slot>` adds to.
class Own {
  readonly tag: unknown;
  readonly props: Readonly<Record<string, unknown>>;
  constructor(tag: unknown, props: Readonly<Record<string, unknown>>) {
    this.tag = tag;
    this.props = props;
  }
}

export const $spare = (tag: unknown, props: Readonly<Record<string, unknown>>): Own => new Own(tag, props);

export const tagOf = (value: unknown): unknown => (value instanceof Own ? value.tag : value);

// The props of a given element under the names it has them by, or for the prop that the next component calls `to`.
export function $as(given: Props | null | undefined, from: string | undefined, to: string | undefined): Props {
  const end = from === undefined ? "" : `.${from}`;
  return Object.fromEntries(Object.entries(given ?? {}).flatMap(([name, value]) => (name.endsWith(end) ? [[`${name.slice(0, name.length - end.length)}${to === undefined ? "" : `.${to}`}`, value]] : [])));
}

const isNone = (value: unknown): boolean => value === undefined || value === null || value === false || value === "";

function joined(one: unknown, other: unknown, textOf: (value: unknown) => string, between: string): unknown {
  if (isNone(one)) return other;
  return isNone(other) ? one : `${textOf(one)}${between}${textOf(other)}`;
}

// What `<Slot>` writes: what it has itself, under what the given element has of its own.
export function $slot(added: Props, given: Props | undefined, prop: string | undefined, value: unknown, file: string, position: string): Props {
  const own = { ...(value instanceof Own ? value.props : {}), ...(prop === undefined ? {} : $as(given, prop, undefined)) };
  const all: Record<string, unknown> = Object.fromEntries(Object.entries(added).filter(([name]) => !name.includes(".")));
  if (own.use !== undefined && own.use !== null && all.use !== undefined && all.use !== null) {
    throw new Error(`${file}:${position}: Both the element in \`${prop ?? "of"}\` and this \`<Slot>\` have a behaviour in \`use\`, and an element has one. Leave \`use\` out on one of them, or write one behaviour that starts both.`);
  }
  for (const [name, one] of Object.entries(own)) {
    if (one === undefined || (name === "children" && one === null)) continue;
    if (name === "class") all.class = joined(one, all.class, classList, " ");
    else if (name === "style") all.style = joined(all.style, one, styleText, ";");
    else all[name] = one;
  }
  if (all.use instanceof BehaviourReference && typeof tagOf(value) === "function") all.use = new BehaviourReference(all.use.id, all.use.file, all.use.given, `${file}:${position}`);
  return all;
}

export function awaitUse(props: object, part: Part): Part {
  const { use } = props as Props;
  if (!(use instanceof BehaviourReference) || use.from === undefined) return part;
  return map(part, (html) => {
    if (!use.placed) throw new Error(`${use.from}: This \`<Slot>\` gives its element a behaviour in \`use\`, and the component that is the element puts it on none. Either that component has a behaviour of its own, and an element has one, so leave \`use\` out on one of the two; or it does not hand \`use\` on, as \`use={… ?? rest.use}\` after its spread does.`);
    return html;
  });
}
