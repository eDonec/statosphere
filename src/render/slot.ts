import { classList, styleText } from "./attributes.ts";
import { BehaviourReference } from "./behaviour.ts";
import { type Html, map, type Part } from "./html.ts";
import { Refusal } from "./refusal.ts";

type Props = Readonly<Record<string, unknown>>;

interface SlotProps {
  // The element, a function that makes it, or a prop that holds either.
  of: unknown;
  [attribute: string]: unknown;
}

export function Slot(_props: SlotProps): Html {
  throw new Refusal("<Slot> is compiled away; it cannot be called as a function. Write `import { Slot } from \"statosphere\";` in the module that writes it.");
}

// Where a module writes the links of an element, for a message about one of them.
interface Places {
  file: string;
  at: Readonly<Record<string, number>>;
}

const places: unique symbol = Symbol("places");

export const placeOfLink = (given: object, name: string): { file: string; start: number } | undefined => {
  const { file = "", at = {} } = (given as { [places]?: Places })[places] ?? {};
  const start = at[name];
  return start === undefined ? undefined : { file, start };
};

// The element that a component writes where it is given none: its tag, and the attributes that `<Slot>` adds to.
const followed: unique symbol = Symbol("followed");

// Whether the browser writes this address, from state that the build does not know.
export const followsState = (given: object, name: string): boolean => (given as { [followed]?: readonly string[] })[followed]?.includes(name) === true;

// Which `<Slot>` gave an attribute, for a message about one that its element cannot take.
const adders: unique symbol = Symbol("adders");

export const adderOf = (given: object, name: string): string | undefined => (given as { [adders]?: Readonly<Record<string, string>> })[adders]?.[name];

class Own {
  readonly tag: unknown;
  readonly props: Readonly<Record<string, unknown>>;
  readonly places: Places | undefined;
  constructor(tag: unknown, props: Readonly<Record<string, unknown>>, places: Places | undefined) {
    this.tag = tag;
    this.props = props;
    this.places = places;
  }
}

export const $spare = (tag: unknown, props: Readonly<Record<string, unknown>> = {}, places?: Places): Own => new Own(tag, props, places);

// What the element that the component makes itself has under this name, which no use can tell the component.
export const $mine = (element: unknown, name: string, spare?: unknown): unknown => (element instanceof Own ? element.props[name] : element === undefined || element === null ? spare : undefined);

export const tagOf = (value: unknown): unknown => (value instanceof Own ? value.tag : value);

// The props of a given element under the names it has them by, or for the prop that the next component calls `to`.
export function $as(given: Props | null | undefined, from: string | undefined, to: string | undefined): Props {
  const end = from === undefined ? "" : `/${from}`;
  return Object.fromEntries(Object.entries(given ?? {}).flatMap(([name, value]) => (name.endsWith(end) ? [[`${name.slice(0, name.length - end.length)}${to === undefined ? "" : `/${to}`}`, value]] : [])));
}

const isNone = (value: unknown): boolean => value === undefined || value === null || value === false || value === "";

function joined(one: unknown, other: unknown, textOf: (value: unknown) => string, between: string): unknown {
  if (isNone(one)) return other;
  if (isNone(other)) return one;
  return [textOf(one), textOf(other)].filter(Boolean).join(between);
}

// What `<Slot>` writes: what it has itself, under what the given element has of its own.
export function $slot(added: Props, given: Props | undefined, prop: string | undefined, value: unknown, file: string, position: string, unmixed: readonly string[] = [], urls: readonly string[] = []): Props {
  const own = { ...(value instanceof Own ? value.props : {}), ...(prop === undefined ? {} : $as(given, prop, undefined)) };
  const all: Record<string | symbol, unknown> = Object.fromEntries(Object.entries(added).filter(([name, one]) => one !== undefined && !name.includes("/") && !(name === prop && one === given?.[name])));
  if (own.use !== undefined && own.use !== null && all.use !== undefined && all.use !== null) {
    throw new Refusal(`${file}:${position}: Both the element in \`${prop ?? "of"}\` and this \`<Slot>\` have a behaviour in \`use\`, and an element has one. Leave \`use\` out on one of them, or write one behaviour that starts both.`);
  }
  for (const [name, one] of Object.entries(own)) {
    if (one === undefined || one === null) continue;
    if (unmixed.includes(name)) {
      const isSpare = value instanceof Own && value.props[name] === one;
      throw new Refusal(`${file}:${position}: This \`<Slot>\` changes \`${name}\` in the browser, and the element ${isSpare ? "after `??`" : `in \`${prop ?? "of"}\``} has \`${name}\` of its own, ${isSpare ? "which only the build knows. Write it on `<Slot>`, with what changes there" : `which comes by a spread. The browser does not see that object. Write \`${name}={…}\` on the element in place of it, or leave it out of the object`}.`);
    }
    if (name === "class") all.class = joined(one, all.class, classList, " ");
    else if (name === "style") all.style = joined(all.style, one, styleText, ";");
    else all[name] = one;
  }
  const names = Object.keys(all).filter((name) => !Object.hasOwn(own, name));
  if (names.length > 0) all[adders] = Object.fromEntries(names.map((name) => [name, `${file}:${position}`]));
  if (value instanceof Own && value.places !== undefined) all[places] = value.places;
  if (urls.length > 0) all[followed] = urls;
  if (all.use instanceof BehaviourReference && typeof tagOf(value) === "function") all.use = new BehaviourReference(all.use.id, all.use.file, all.use.given, `${file}:${position}`, all.use.late);
  return all;
}

export function awaitUse(props: object, part: Part): Part {
  const { use } = props as Props;
  if (!(use instanceof BehaviourReference) || use.from === undefined) return part;
  return map(part, (html) => {
    if (!use.placed) throw new Refusal(`${use.from}: This \`<Slot>\` gives its element a behaviour in \`use\`, and the component that is the element puts it on none. Either that component has a behaviour of its own, and an element has one, so leave \`use\` out on one of the two; or it does not hand \`use\` on, as \`use={… ?? rest.use}\` after its spread does.`);
    return html;
  });
}
