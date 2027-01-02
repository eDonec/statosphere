import { basename } from "node:path";
import {
  isOwnName,
  ownName,
  depthOf,
  partsOf,
  spares,
  calledProp,
  calledTags,
  significant,
  absenceTest,
  aliasedName,
  attributeValue,
  propAt,
  type ComponentFunction,
  componentFunctions,
  declaredNames,
  entryOf,
  exportNameOfDeclaration,
  findJsxAttribute,
  functionNameOf,
  givenNames,
  functionIn,
  handlerIn,
  isHandlerName,
  isJsxExpression,
  type Identifier,
  identifiersIn,
  importedAs,
  isArrowFunction,
  isBinaryExpression,
  isBindingElement,
  isCallExpression,
  isComponentFunction,
  isConditionalExpression,
  isFunctionDeclaration,
  isFunctionExpression,
  isHandlerProp,
  isHostTag,
  isIdentifier,
  isJsxAttribute,
  isJsxSpreadAttribute,
  isObjectBindingPattern,
  isObjectLiteralExpression,
  isJsxElement,
  isJsxFragment,
  isJsxSelfClosingElement,
  isParameterDeclaration,
  isPropertyAccessExpression,
  isStringLiteral,
  isVariableDeclaration,
  type JsxTagged,
  jsxAttributeName,
  jsxOpenings,
  jsxTagName,
  mapCallbackOf,
  moduleConstants,
  importsAt,
  namespaceImports,
  placedFunctions,
  type Node,
  optionalPropAt,
  mayBeUntold,
  isSourceFile,
  propsBase,
  renamed,
  type Renaming,
  elementTags,
  isJsxElementLike,
  openingOf,
  slotUses,
  sourceName,
  providedContext,
  providedElement,
  rootLeaves,
  rootTagsOf,
  runeOf,
  runtimeImports,
  type SourceFile,
  SyntaxKind,
  unwrap,
  unwrapAll,
  valueImports,
  waitsForSide,
  walk,
  usedOf,
  keyOfElement,
} from "../ts/nodes.ts";
import { madeInRows } from "../ts/calls.ts";
import type { GivenPlace } from "../ts/elements.ts";
import { editsOf, isControl } from "./controls.ts";
import { isFirstValue, settledBy } from "./first.ts";
import { assignmentOf, computes } from "./classify.ts";
import { writtenBy, consumedBy, type ContextRead, type Fact, fieldRead, handlerImports, isFunctionAt, isTested, livenessOf, statePlace, patternField, type SharedFact, shareable, sharedOf, usedAsShared } from "./facts.ts";
import { type Hand, type Held, type HeldValues, giftsOf, handsOf, heldBy, isEmpty, isHeldTag, isInnerName, type Named, namesWritten, propsNeeded, type WrittenName } from "./forms.ts";
import { givenBy, type GivenProps, type GivenSpread } from "./gifts.ts";
import { controlHandlers, controlValues, type Feed, type Gift as ControlGift, type LooseFeed } from "./heard.ts";
import { links } from "./lists.ts";
import { keepsInstance, wholeRow } from "./parts.ts";
import { isWholeUse, takesUnnamed } from "./rows.ts";
import { groupedBy, NamedValues, readersOf, settle } from "./settle.ts";
import { type Shape, shapesOf } from "./shapes.ts";
import { declarationsIn, emptyStart, rowsAround, type StoreField } from "./starts.ts";

// Where a value may come from: state of the component, one of its props, or a name another module exports.
export type Origin = { kind: "state"; fixed?: boolean } | { kind: "prop"; name: string; absence?: boolean } | { kind: "context"; name: string; fields?: readonly string[] } | { kind: "import"; specifier: string; name: string; fields?: readonly string[] };

// `held` is a tag of the component it is written in, whose values are chosen in the build.
export type Target = Named | { held: string } | { file: string; name: string };

// What a tag of a component may hold, over the whole site.
export type Candidate = { file: string; name: string } | { element: string };

// One that a use gives, and whether it gives an element of it.
type GivenCandidate = Candidate & { given?: true };

type SiteTags = ReadonlyMap<string, ReadonlyMap<string, ReadonlyMap<string, readonly Candidate[]>>>;

// What one use gives to the props that reach a tag. A prop that is not here is not given, or not to be seen.
type Given = ReadonlyMap<string, GivenCandidate>;

export function heldIn({ tags, together }: Pick<SitePasses, "tags" | "together">, file: string, name: string): HeldValues<Candidate> | undefined {
  const held = tags.get(file)?.get(name);
  return held && { tags: held, together: together.get(file)?.get(name) ?? [] };
}

export interface Pass {
  target: Target;
  prop: string;
  place: string;
  value: readonly Origin[];
  row: readonly Origin[];
  // It cannot be written into the row, for what it is given or where it stands.
  whole: boolean;
  // The row is in a row of another list.
  inner: boolean;
  // Which tag of the module it stands on, and what that tag gives by its text.
  opening: number;
  given: readonly string[];
  spreads: readonly GivenSpread[];
  // Those of them that hold a prop of this component as it is, so they are given where a use gives that one.
  handed: readonly { name: string; from: string }[];
  // The props that a use of this component gives where the build comes to this tag.
  needs: readonly string[];
  // The props that settle the value, or undefined when it may be `undefined`.
  settledBy?: readonly string[] | undefined;
  // It stands in a side of a condition, which the build may render with no value for what it is passed.
  hidden: boolean;
  // `value` is a handler that the component wrote.
  handler?: boolean;
  // `value` is what a function under another name than `on*` reads, or `props` are the props it may be. It follows where the browser calls it.
  called?: Called;
  // It is the name of a function of the component.
  named?: boolean;
  // The imports that make it one where they are functions.
  functions?: readonly { specifier: string; name: string }[];
  // The prop of its own that it passes on as it is.
  alone?: string;
  // A spread of the props, which passes on every name but these.
  except?: readonly string[];
  rename?: Renaming;
}

interface Called {
  written: boolean;
  // Whether it assigns anything, which makes it a handler under a wrong name.
  writes: boolean;
  props: readonly Origin[];
  functions: readonly { specifier: string; name: string }[];
}

// What an expression of a component reads that the browser may work out again: `always` in a handler or an effect, else where one of them follows state.
interface Ask {
  always: boolean;
  // The browser writes it before a push can bring anything.
  beside: boolean;
  // It is the value of a provider, whose functions a script of any reader may call.
  provides: boolean;
  // Only a child reads it.
  handed: boolean;
  from: readonly Origin[];
}

// The components that are the whole result of another, and what tells whether that other one is live. `chosen` says that it has more than one.
interface RootUse extends LiveUse {
  targets: readonly Target[];
  chosen: boolean;
}

export interface LiveUse {
  live: boolean;
  uses: readonly { specifier: string; name: string; fields: readonly string[] | undefined }[];
  // The contexts of its own module that it reads.
  contexts: readonly ContextRead[];
  handlers: readonly { specifier: string; name: string }[];
  // The fields it reads in a pass over the page.
  written: readonly { target: Named | { local: string }; fields: readonly string[] }[];
}

// A prop of a component whose value may stand in a side of a condition, with what that condition reads. `*` is every prop.
export interface Tuck {
  prop: string;
  when: readonly Origin[];
}

// What a component gives another one to place: JSX of its own, or props of its own that may hold JSX.
export interface Slot {
  // Undefined where the compiler cannot tell which component it is.
  target: Target | undefined;
  prop: string;
  jsx: boolean;
  // What the texts between the tags read. One that follows state gets an element of this component around it.
  texts: readonly Origin[];
  from: readonly string[];
}

// Where a component is used: what the conditions around it read, and the components it is given to, as children or in an attribute.
const untraced = -1;
const nowhere: ReadonlySet<number> = new Set();
const noContexts: ReadonlySet<string> = new Set();

interface Spot {
  at: number;
  into: readonly string[] | undefined;
}

export interface Use {
  target: Target | undefined;
  when: readonly Origin[];
  row: readonly Origin[];
  whole: boolean;
  inner: boolean;
  // Whether the build renders no such row, for each list around it.
  empty: readonly (boolean | StoreField)[];
  within: readonly { target: Target | undefined; prop: string; at: number }[];
  opening: number;
  paths: readonly (readonly number[])[];
}

export type Stand = Pick<Use, "within" | "paths">;

// A provider of a context: what its value reads, and the fields in it that are no `$state` of the component.
export interface Provides {
  context: Target;
  // Declared live in this module, which only its own tree tells.
  live: boolean;
  place: string;
  // What each field comes from; `*` is a value or a spread whose fields are not written out.
  // `first` is what its first values come from, which move nothing unless the component is shown later.
  fields: readonly { name: string; from: readonly Origin[]; first: readonly Origin[]; called?: Called | undefined }[];
  // A field reads what the condition of the side around the provider tests.
  waits: boolean;
  // The value is no object literal, so whether there is one may change too.
  whole: boolean;
  fixed: readonly string[];
  needs: readonly string[];
  // Where its tag stands.
  opening: number;
}

// What the providers of a context do to it: `followed` is a context of the build with a field that follows state, `fields` are those that do, each with the first place that makes it, and `fixed` are the read-only fields.
export interface ContextMoves {
  followed: boolean;
  place: string;
  fields: ReadonlyMap<string, string>;
  fixed: ReadonlyMap<string, string>;
  // Fields that get a value once: no provider changes one that it has given.
  first: ReadonlySet<string>;
  // Fields that a provider gives state and no component reads.
  unread: ReadonlySet<string>;
  // Fields that some component reads in a pass over the page, so that a function in one is called there.
  written: ReadonlySet<string>;
  // Fields that hold a function and follow no state, each with the components that call it in the browser.
  functions: ReadonlyMap<string, FunctionField>;
  // Fields that client code reads, or may.
  asked: ReadonlySet<string>;
  apart: ReadonlySet<string>;
  parts: ReadonlyMap<string, Tags>;
}

export interface FunctionField {
  place: string;
  readers: ReadonlySet<string>;
}

// What `<Slot>` adds and the component that it is given does not take, by the tag that gives that component.
export interface Lost {
  // Where the tag starts, and the prop that holds the component there. Without one the tag is the `<Slot>` itself.
  at: number;
  given: string | undefined;
  prop: string;
  component: string;
  // The component whose `<Slot>` adds it.
  readonly by: string | undefined;
  // `children` is what stands between the tags, of which only the module itself knows whether it can change.
  // `slot` loses nothing: a `<Slot>` has the element that is given here, and writes its children only where the element has none.
  kind: "handler" | "state" | "fixed" | "children" | "slot";
}

// Whether no use on the site that starts an instance gives a component this prop. Told only of the props that choose what a component returns.
export interface Reached {
  // `hasOwn` tells of a component that has client code in every use.
  neverGiven: (hasOwn: (key: string) => boolean) => (key: string, prop: string) => boolean;
}

export interface SitePasses {
  live: ReadonlyMap<string, Followed>;
  contexts: ReadonlyMap<string, ReadonlyMap<string, ContextMoves>>;
  // The components that write a function which another one calls in the browser, as file and name.
  givers: ReadonlySet<string>;
  // Of each component, the tags that a row writes in place and gives a function, which they get as any other prop.
  written: ReadonlyMap<string, ReadonlySet<number>>;
  // Those of an imported module that no tag and no value of the site names.
  unused: ReadonlySet<string>;
  asked: ReadonlyMap<string, ReadonlySet<string>>;
  // Those of them that every use has to give, whether it passes state or not.
  always: ReadonlyMap<string, ReadonlySet<string>>;
  calledWith: ReadonlyMap<string, ReadonlyMap<string, ReadonlySet<string>>>;
  // Props that a script of the component, or a reader of its context, may read before anything is passed.
  runs: ReadonlyMap<string, ReadonlyMap<string, string>>;
  // Of each component, the tags that give what the browser calls in that use, as `start name`.
  gets: ReadonlyMap<string, ReadonlySet<string>>;
  // The modules that give a component something its client code may call, and that only a type tells.
  doubted: ReadonlySet<string>;
  lost: ReadonlyMap<string, readonly Lost[]>;
  // Of the tags that are given state or a handler, or are the root of their component.
  tags: SiteTags;
  // Of a component with several such tags, the values that some use gives them together, as places in `tags`.
  together: ReadonlyMap<string, ReadonlyMap<string, readonly ReadonlyMap<string, number>[]>>;
}

// What a component is where a client-list row uses it.
export interface Traits {
  plain: boolean;
  instance: boolean;
  // Whether something of it has to end with its row, and whether it asks for an id.
  ends: boolean;
  ids: boolean;
  // The imports it reads that may be a store or a context, and whether it reads a build-time context of its own module.
  built: boolean;
  uses: readonly { specifier: string; name: string }[];
}

export interface Gift extends GivenProps {
  opening: number;
  target: Target;
  handed: Pass["handed"];
  written: readonly WrittenName[];
}

interface SlotTag {
  at: number;
  tag: string;
  prop: string | undefined;
  needs: readonly string[];
  // What its children are made of.
  inside: readonly Origin[];
}

export interface ModulePasses {
  provides: ReadonlyMap<string, readonly Provides[]>;
  uses: ReadonlyMap<string, readonly Use[]>;
  stands: ReadonlyMap<string, ReadonlyMap<string, readonly Stand[]>>;
  // The components that a client-list row can be written with, and those that only stand in one whole.
  traits: ReadonlyMap<string, Traits>;
  // What it writes outside every component, which may be placed anywhere.
  loose: readonly (Target | undefined)[];
  looseFeeds: readonly LooseFeed[];
  // Whether a component of it may have an effect.
  effects: boolean;
  // The components it names other than as a tag, which are those a tag that holds a value may stand for.
  values: readonly Target[];
  tucks: ReadonlyMap<string, readonly Tuck[]>;
  slots: ReadonlyMap<string, readonly Slot[]>;
  roots: ReadonlyMap<string, RootUse>;
  lives: ReadonlyMap<string, LiveUse>;
  // What each component may return.
  shapes: ReadonlyMap<string, readonly Shape[]>;
  // What the text of each component says of its tags that are held in a name, and what each gives to such a tag of another. JSX outside every component is under "".
  held: ReadonlyMap<string, ReadonlyMap<string, Held>>;
  hands: ReadonlyMap<string, readonly Hand[]>;
  // The props of each component that hold the element of a `<Slot>`, and the uses that give markup to a prop.
  slotted: ReadonlyMap<string, readonly string[]>;
  shaped: ReadonlyMap<string, readonly string[]>;
  // Each `<Slot>` of a component: where it starts, its tag, the prop that holds the element, and the props that a use gives where the build comes to it.
  slotTags: ReadonlyMap<string, readonly SlotTag[]>;
  // What the elements have that stand for those props where a use gives none, `class/render`.
  spare: ReadonlyMap<string, readonly string[]>;
  gifts: ReadonlyMap<string, readonly Hand[]>;
  // Of `class` and `style`, those that each component reads by their name.
  worded: ReadonlyMap<string, ReadonlySet<string>>;
  // Those whose result is a provider that holds more than one host element.
  rootless: ReadonlyMap<string, LiveUse>;
  components: ReadonlyMap<string, readonly Pass[]>;
  asks: ReadonlyMap<string, readonly Ask[]>;
  // The functions that a tag may be given, which are components once one is.
  placed: readonly string[];
  // What each tag of a component gives, also where none of it follows state. JSX outside every component is under "".
  gives: ReadonlyMap<string, readonly Gift[]>;
  keeps: ReadonlyMap<string, readonly Origin[]>;
  // The props each component can read, or undefined for all of them.
  takes: ReadonlyMap<string, readonly string[] | undefined>;
  // The same, where one that takes its props whole and reads some of them takes no others.
  reads: ReadonlyMap<string, readonly string[] | undefined>;
  // The components that name `children` in their parameter, to keep them out of the rest, and never read them.
  childless: ReadonlySet<string>;
  // The props that lead to one of the things a component of it returns, and those it calls.
  leads: readonly string[];
  // The props that each component calls and that are no handlers.
  calls: ReadonlyMap<string, ReadonlySet<string>>;
  // For each component, the props it gives to a form control as they are, each with the attribute. A spread may hold both.
  controls: ReadonlyMap<string, ReadonlyMap<string, string>>;
  feeds: ReadonlyMap<string, readonly Feed[]>;
  imports: readonly string[];
  // The props that it gives something the text does not tell to be a function or not. A spread may hold any.
  doubts: readonly { target: Target; prop: string }[];
}

export interface Follow {
  place: string;
  handler: boolean;
  // Of the props that tests ask for in the site, those that each use that passes this one gives with it. `*` is any.
  given: ReadonlySet<string>;
  // Each use that passes state passes a value that the build knows and that is never `undefined`.
  settled: boolean;
  // Of a function under another name than `on*`: what it reads follows state, so what the component makes with it does too.
  moves?: boolean;
  // The components that the uses which pass it give in the props that hold a tag, by those props. A prop that is not there may hold any.
  tags?: Tags | undefined;
  // The same for the uses where it keeps its value too.
  allTags?: Tags | undefined;
  // The props that such a use may give in a spread, so that it counts as giving them, each with the place of the spread.
  doubts?: ReadonlyMap<string, string>;
  // Passed on only because a push holds every live prop of the child: no use gives it state, so it keeps its value.
  echo?: boolean;
  // A class or a style that ends up in what `<Slot>` writes, so each use gives it as a text.
  text?: true;
}

type Tags = ReadonlyMap<string, ReadonlySet<string>>;

const joinTags = (all: readonly (Tags | undefined)[]): Tags | undefined => {
  const [first, ...rest] = all;
  if (first === undefined || rest.includes(undefined)) return undefined;
  return new Map([...first].flatMap(([prop, tags]) => (rest.every((other) => other?.has(prop)) ? [[prop, new Set([...tags, ...rest.flatMap((other) => [...(other?.get(prop) ?? [])])])] as const] : [])));
};

const sizeOf = (tags: Tags | undefined): string => (tags === undefined ? "" : [...tags].map(([prop, found]) => `${prop} ${found.size}`).join());

export const isHolding = (given: ReadonlyMap<string, Follow> | undefined): boolean => given !== undefined && given.size > 0 && [...given.values()].every((follow) => follow.echo === true && follow.given.size === 0);

export const followsState = (follow: Follow | undefined): boolean => follow !== undefined && (!follow.handler || follow.moves === true);

// `open === undefined` asks what each use gives, which does not change where the value is settled.
export const isFixedTest = (origin: Origin, follow: Follow | undefined): boolean => origin.kind === "prop" && origin.absence === true && follow?.settled === true;

export const isReached = ({ given }: Follow, needs: readonly string[]): boolean =>
  needs.length === 0 || [...given].some((use) => use === "*" || needs.every((name) => use.split(" ").includes(name)));

// For each component of a module, the props some parent passes state or a handler to, each with the first place that does.
export type Followed = ReadonlyMap<string, ReadonlyMap<string, Follow>>;

const isFunction = (node: Node): boolean => isArrowFunction(node) || isFunctionExpression(node) || isFunctionDeclaration(node);

const isJsx = (node: Node): boolean => isJsxElement(node) || isJsxSelfClosingElement(node) || isJsxFragment(node);

const ownState = "own";

const isLiveShared = (fact: SharedFact | Fact | undefined): boolean => fact?.kind === "store" || (fact?.kind === "context" && fact.live);

function placeOf(tree: SourceFile, file: string, opening: JsxTagged, given?: string): string {
  const before = tree.text.slice(0, opening.getStart()).split("\n");
  return `\`<${jsxTagName(opening)}${given === undefined ? "" : ` ${given}`}>\` in ${file}:${before.length}:${(before.at(-1) ?? "").length + 1}`;
}

// The element that a prop is written on: the use itself, or an element given in one of its props.
function writerOf(opening: JsxTagged, prop: string): JsxTagged {
  const [, ...way] = partsOf(prop);
  return way.reduceRight<JsxTagged>((outer, name) => {
    const held = outer.attributes.properties.filter(isJsxAttribute).find((attribute) => jsxAttributeName(attribute) === name);
    const tag = held === undefined ? undefined : attributeValue(held);
    const whole = tag === undefined ? undefined : elementTags.get(unwrap(tag))?.whole;
    return whole !== undefined && isJsxElementLike(whole) && !isJsxFragment(whole) ? openingOf(whole) : outer;
  }, opening);
}

// The name a context goes by in the site: that of its export.
function exportedAs(tree: SourceFile, name: string): string {
  const declaration = moduleConstants(tree).find((constant) => constant.name === name)?.declaration;
  return (declaration && exportNameOfDeclaration(declaration, name)) ?? name;
}

function originsIn(tree: SourceFile, fn: ComponentFunction, inJsx = false): { of(node: Node): Origin[]; firstsOf(node: Node): Origin[]; isState(node: Node): boolean; listOf(node: Node): Origin[]; isFunctionName(node: Node): boolean } {
  // What the values that nothing assigns come from, while `firstsOf` asks for it.
  let firsts: Origin[] | undefined;
  const parameter = fn.parameters[0];
  const constants = new Map(moduleConstants(tree).map(({ name, value }) => [name, value]));
  const imports = valueImports(tree);
  const namespaces = namespaceImports(tree);
  const makers = inJsx ? undefined : placedFunctions(tree);

  const declarationOf = declarationsIn(fn);
  const memberOf = (id: Identifier): string | undefined => (isPropertyAccessExpression(id.parent) && id.parent.expression === id ? id.parent.name.text : undefined);
  const outside = (id: Identifier): Origin[] => {
    const name = aliasedName(tree, id.text);
    const constant = constants.get(name);
    if (constant !== undefined) {
      const shared = sharedOf(constant) as SharedFact | undefined;
      return isLiveShared(shared) ? [{ kind: "state" }] : shared?.kind === "context" ? [{ kind: "context", name: exportedAs(tree, name) }] : [];
    }
    const imported = imports.find(({ local }) => local === name);
    if (imported !== undefined) return [{ kind: "import", specifier: imported.specifier, name: imported.name }];
    const space = namespaces.find(({ local }) => local === name);
    const member = memberOf(id);
    return space === undefined || member === undefined ? [] : [{ kind: "import", specifier: space.specifier, name: member }];
  };
  const propOf = (id: Identifier, name: Node): Origin[] => {
    const member = memberOf(id);
    const whole: Origin[] = member === undefined ? (inJsx ? [{ kind: "prop", name: "*" }] : []) : [{ kind: "prop", name: member }];
    let element: Node = name.parent;
    if (element === parameter) return whole;
    while (element.parent.parent !== parameter) element = element.parent;
    if (!isBindingElement(element) || element.dotDotDotToken !== undefined) return whole;
    const key = element.propertyName ?? element.name;
    return key !== undefined && (isIdentifier(key) || isStringLiteral(key)) ? [{ kind: "prop", name: key.text }] : [];
  };
  const testOf = (id: Identifier, found: Origin[]): Origin[] => (absenceTest(id) === undefined ? found : found.map((origin) => ({ ...origin, absence: true })));
  const fieldNamed = (name: Node, variable: Node): string => {
    let element: Node = name.parent;
    while (element.parent.parent !== variable) element = element.parent;
    return isBindingElement(element) && isObjectBindingPattern(element.parent) ? patternField(element) : "*";
  };
  const declaring = (name: Node): Node => {
    let node = name.parent;
    while (isBindingElement(node) || (!isVariableDeclaration(node) && !isParameterDeclaration(node) && !isFunction(node) && node.parent !== undefined && node !== fn)) node = node.parent;
    return node;
  };
  const from = (id: Identifier, seen: Set<Node>, enter: (node: Node) => Origin[]): Origin[] => {
    const name = declarationOf(id);
    if (name === undefined) return outside(id);
    const declaration = declaring(name);
    if (declaration === parameter) return testOf(id, propOf(id, name));
    const variable = isVariableDeclaration(declaration) ? declaration : undefined;
    const used = usedOf(variable?.initializer);
    const context = used?.call.arguments[0];
    if (variable !== undefined && context !== undefined && isIdentifier(context)) {
      const fields = used?.field !== undefined ? [used.field] : isIdentifier(variable.name) ? (fieldRead(id) ?? []) : [fieldNamed(name, variable)];
      return outside(context).map((origin) => (origin.kind === "context" || origin.kind === "import" ? { ...origin, fields } : origin));
    }
    if (seen.has(declaration)) return [];
    seen.add(declaration);
    if (isFunctionDeclaration(declaration)) return enter(declaration);
    const row = isParameterDeclaration(declaration) && !inJsx ? itemOf(declaration, seen) : [];
    if (row.length > 0) return row;
    const value = isVariableDeclaration(declaration) ? declaration.initializer : undefined;
    if (value === undefined) return [];
    const rune = runeOf(unwrap(value));
    // What nothing assigns keeps its first value, and so does a constant made from it.
    if (rune === "$state") {
      const fixed = !inJsx && variable !== undefined && isFirstValue(variable);
      if (fixed) firsts?.push(...enter(value));
      return [{ kind: "state", fixed }];
    }
    return rune === "$resource" ? [{ kind: "state" }] : rune === "$derived" ? enter(value) : enter(value).filter((origin) => origin.kind !== "state" || origin.fixed !== true);
  };
  // An item comes from its list, and in a row of another list also from the browser, as that row does.
  const itemOf = (parameter: Node, seen: Set<Node>): Origin[] => {
    const found: Origin[] = [];
    const own = parameter.parent;
    if (!isCallExpression(own.parent) || mapCallbackOf(own.parent) !== own) return found;
    for (let node = own; node.parent !== undefined && node !== fn; node = node.parent) {
      const { parent } = node;
      if (!isCallExpression(parent) || mapCallbackOf(parent) !== node || !isPropertyAccessExpression(parent.expression)) continue;
      const within = new Set(seen);
      found.push(...list(parent.expression.expression, within));
    }
    return found;
  };
  const isChain = (node: Node): boolean => {
    const inner = unwrapAll(node);
    if (isIdentifier(inner)) return true;
    if (isPropertyAccessExpression(inner)) return isChain(inner.expression);
    return isCallExpression(inner) && isPropertyAccessExpression(inner.expression) && links.has(inner.expression.name.text) && isChain(inner.expression.expression);
  };
  // What a function that makes JSX declares and reads for itself is its own, as in any component.
  const isOwnOfMaker = (id: Identifier): boolean => {
    let maker: Node | undefined = id;
    while (maker !== undefined && maker !== fn && makers?.has(maker) !== true) maker = maker.parent as Node | undefined;
    if (makers === undefined || maker === undefined || maker === fn) return false;
    const { end } = maker;
    const start = maker.getStart();
    const name = declarationOf(id);
    const isInside = (node: Node | undefined): boolean => node !== undefined && node.getStart() >= start && node.end <= end;
    return isInside(name) || (isCallExpression(id.parent) && runeOf(id.parent) !== undefined && id.parent.arguments.includes(id));
  };
  const read = (node: Node, seen: Set<Node>): Origin[] =>
    identifiersIn(node, inJsx ? undefined : isJsx).flatMap((id) => (isOwnOfMaker(id) ? [] : from(id, seen, (inner) => read(inner, seen))));
  // What the items of a `.map()` come from, by the names `rootOf` follows; what a `.filter()` reads is left out.
  const list = (node: Node, seen: Set<Node>): Origin[] => {
    const inner = unwrapAll(node);
    if (isIdentifier(inner)) return from(inner, seen, (value) => list(value, seen));
    if (isPropertyAccessExpression(inner)) {
      const own = isIdentifier(inner.expression) ? from(inner.expression, new Set(seen), () => []) : [];
      return own.length > 0 ? own : list(inner.expression, seen);
    }
    if (!isCallExpression(inner)) return [];
    const [argument] = inner.arguments;
    if (runeOf(inner) !== undefined) return argument === undefined ? [] : isChain(argument) ? list(argument, seen) : read(argument, seen);
    return isPropertyAccessExpression(inner.expression) ? list(inner.expression.expression, seen) : [];
  };
  return {
    of: (node) => read(node, new Set()),
    firstsOf(node) {
      const found: Origin[] = [];
      firsts = found;
      read(node, new Set());
      firsts = undefined;
      return found;
    },
    isState(node) {
      const name = isIdentifier(node) ? declarationOf(node) : undefined;
      const declaration = name === undefined ? undefined : declaring(name);
      return declaration !== undefined && isVariableDeclaration(declaration) && declaration.initializer !== undefined && runeOf(unwrap(declaration.initializer)) === "$state";
    },
    listOf: (node) => list(node, new Set()),
    isFunctionName(node) {
      const name = isIdentifier(node) ? declarationOf(node) : undefined;
      const declaration = name === undefined ? undefined : declaring(name);
      return declaration !== undefined && (isFunctionDeclaration(declaration) || (isVariableDeclaration(declaration) && declaration.initializer !== undefined && isFunction(unwrap(declaration.initializer))));
    },
  };
}

function conditionsAround(fn: ComponentFunction, node: Node): Node[] {
  const found: Node[] = [];
  for (let inner: Node = node; inner !== fn; inner = inner.parent) {
    const { parent } = inner;
    if (isConditionalExpression(parent) && parent.condition !== inner) found.push(parent.condition);
    if (isBinaryExpression(parent) && parent.right === inner && parent.operatorToken.kind === SyntaxKind.AmpersandAmpersandToken) found.push(parent.left);
  }
  return found;
}

const isInSide = (fn: ComponentFunction, opening: Node): boolean => conditionsAround(fn, opening).length > 0;

function holdsMarkup(node: Node): boolean {
  let found = false;
  walk(node, (inner) => {
    found ||= isJsx(inner);
    return found ? false : undefined;
  });
  return found;
}

const isInJsx = (fn: ComponentFunction, node: Node): boolean => {
  for (let outer: Node = node; outer !== fn; outer = outer.parent) if (isJsx(outer)) return true;
  return false;
};

function tucksOf(tree: SourceFile, fn: ComponentFunction): Tuck[] {
  const found: Tuck[] = [];
  let through: ReturnType<typeof originsIn> | undefined;
  let plain: ReturnType<typeof originsIn> | undefined;
  for (const id of identifiersIn(fn)) {
    if (!isInJsx(fn, id)) continue;
    const conditions = conditionsAround(fn, id);
    if (conditions.length === 0) continue;
    through ??= originsIn(tree, fn, true);
    const props = through.of(id).flatMap((origin) => (origin.kind === "prop" ? [origin.name] : []));
    if (props.length === 0) continue;
    plain ??= originsIn(tree, fn);
    const { of } = plain;
    const when = conditions.flatMap((condition) => of(condition));
    if (when.length > 0) found.push(...props.map((prop) => ({ prop, when })));
  }
  return found;
}

function tagValue(tree: SourceFile, fn: ComponentFunction, opening: JsxTagged): Node | undefined {
  const [id] = identifiersIn(opening.tagName);
  if (id === undefined) return undefined;
  const local = declaredNames(fn).find((name) => name.text === id.text)?.parent;
  if (local === undefined) return moduleConstants(tree).find(({ name }) => name === aliasedName(tree, id.text))?.value;
  return isVariableDeclaration(local) || isBindingElement(local) ? local.initializer : undefined;
}

function controlsOf(tree: SourceFile, fn: ComponentFunction): Map<string, string> {
  const found = new Map<string, string>();
  for (const opening of jsxOpenings(fn)) {
    const { properties } = opening.attributes;
    if (properties.length === 0) continue;
    let tags: string[] | undefined;
    const isBound = (name: string): boolean => {
      if (tags === undefined) {
        tags = isHostTag(opening) ? [jsxTagName(opening)] : [];
        const value = tags.length === 0 ? tagValue(tree, fn, opening) : undefined;
        if (value !== undefined) {
          walk(value, (node) => {
            if (isStringLiteral(node)) tags?.push(node.text);
            return undefined;
          });
        }
      }
      return tags.length > 0 && tags.every((tag) => isControl(tag, name));
    };
    const names = properties.filter(isJsxAttribute).map((attribute) => jsxAttributeName(attribute).toLowerCase());
    for (const property of properties) {
      const name = isJsxAttribute(property) ? jsxAttributeName(property).toLowerCase() : "";
      const prop = isJsxAttribute(property) && ["value", "checked"].includes(name) ? optionalPropAt(attributeValue(property)) : undefined;
      if (prop !== undefined && isBound(name)) found.set(prop, name);
      const base = isJsxSpreadAttribute(property) ? propsBase(property.expression) : undefined;
      if (base !== undefined) for (const held of ["value", "checked"]) if (!base.except.includes(held) && !names.includes(held) && isBound(held)) found.set(held, held);
    }
  }
  return found;
}

const isControlTag = (tree: SourceFile, fn: ComponentFunction, opening: JsxTagged): boolean => {
  if (isHostTag(opening)) return isControl(jsxTagName(opening), "value");
  // What a use gives it to write may be a control.
  if (slotUses.has(opening)) return true;
  let found = false;
  walk(tagValue(tree, fn, opening) ?? opening.tagName, (node) => {
    found ||= isStringLiteral(node) && isControl(node.text, "value");
    return undefined;
  });
  return found;
};

function controlGifts(opening: JsxTagged, control: boolean, fromOf: (value: Node | undefined, isHandler: boolean) => string[]): ControlGift[] {
  return opening.attributes.properties.flatMap((property): ControlGift[] => {
    if (isJsxSpreadAttribute(property)) {
      const base = propsBase(property.expression);
      return [{ name: "*", from: [], ...(base && { except: base.except, ...(base.rename && { rename: base.rename }) }) }];
    }
    if (!isJsxAttribute(property)) return [];
    const written = jsxAttributeName(property);
    const name = control ? ([...controlValues, ...controlHandlers].find((each) => each.toLowerCase() === written.toLowerCase()) ?? written) : written;
    if (isHostTag(opening) && name === written && ![...controlValues, ...controlHandlers].includes(name)) return [];
    return [{ name, from: fromOf(attributeValue(property), isHandlerProp(name)) }];
  });
}

// What the element that a use gives to `<Slot>` has of its own.
function ownGifts(opening: JsxTagged): ControlGift[] {
  const prop = slotUses.get(opening)?.prop;
  return prop === undefined ? [] : [...controlValues, ...controlHandlers].map((name) => ({ name, from: [ownName(name, prop)], beside: true }));
}

function feedsOf(tree: SourceFile, fn: ComponentFunction): Feed[] {
  let origins: ReturnType<typeof originsIn> | undefined;
  const fromOf = (value: Node | undefined, isHandler: boolean): string[] => {
    if (value === undefined || isStringLiteral(value)) return [""];
    origins ??= originsIn(tree, fn);
    const found = origins.of(value);
    const props = [...new Set(found.flatMap((origin) => (origin.kind === "prop" && (!isHandler || isHandlerProp(origin.name)) ? [origin.name] : [])))];
    return props.length === 0 || found.some(({ kind }) => kind !== "prop") ? [...props, ""] : props;
  };
  return jsxOpenings(fn).flatMap((opening): Feed[] => {
    const control = isControlTag(tree, fn, opening);
    if (!control && isHostTag(opening)) return [];
    const targets = targetsOf(tree, fn, opening);
    if (!control && targets.length === 0) return [];
    return [{ control, ...(control ? editsOf(opening) : { radio: false, typed: false }), row: rowsAround(fn, opening).length > 0, targets, gifts: [...controlGifts(opening, control, fromOf), ...ownGifts(opening)] }];
  });
}

// The components a tag that is no component's own name may stand for: those its initialiser names, none for a host tag, undefined where it has none.
function heldTags(tree: SourceFile, fn: ComponentFunction, opening: JsxTagged): Target[] | undefined {
  const value = tagValue(tree, fn, opening);
  return value && identifiersIn(value).filter(({ text }) => /^[A-Z]/.test(text)).map(({ text }) => importedAs(tree, text) ?? { local: text });
}

// The component `ui.Card` names, where `ui` is all of a module.
function inNamespace(tree: SourceFile, node: Node): Target | undefined {
  if (!isPropertyAccessExpression(node) || !isIdentifier(node.expression)) return undefined;
  const { text } = node.expression;
  const space = namespaceImports(tree).find(({ local }) => local === text);
  return space && { specifier: space.specifier, name: node.name.text };
}

// The names that hold what stands at a node: its variables, or an array it is added to.
function holdersOf(fn: ComponentFunction, node: Node): readonly Identifier[] {
  const { parent } = node;
  if (isVariableDeclaration(parent)) return declaredNames(parent.name);
  if (isFunctionDeclaration(parent)) return parent !== fn && parent.name !== undefined ? [parent.name] : [];
  if (isBinaryExpression(parent)) return parent.right === node && parent.operatorToken.kind === SyntaxKind.EqualsToken ? identifiersIn(parent.left) : [];
  const callee = isCallExpression(parent) && parent.expression !== node ? parent.expression : undefined;
  return callee !== undefined && isPropertyAccessExpression(callee) && ["push", "unshift"].includes(callee.name.text) ? identifiersIn(callee.expression) : [];
}

// The uses whose prop reaches a `<Slot>` in some component, by their module: each may give an element, or hand on what holds one.
export function givenPlaces(modules: ReadonlyMap<string, ModulePasses>, find: Find, tags: SiteTags): ReadonlyMap<string, readonly GivenPlace[]> {
  const found = new Map<string, Map<string, GivenPlace>>();
  if ([...modules.values()].every(({ slotted }) => slotted.size === 0)) return new Map();
  const wanted = new Map<string, Set<string>>();
  const want = (key: string, prop: string): boolean => {
    const known = wanted.get(key) ?? new Set<string>();
    if (known.has(prop) || isOwnName(prop)) return false;
    wanted.set(key, known.add(prop));
    return true;
  };
  for (const [file, { slotted }] of modules) for (const [name, props] of slotted) for (const prop of props) want(`${file}\n${name}`, prop);
  for (let changed = true; changed; ) {
    changed = false;
    for (const [file, { hands, gifts }] of modules) {
      for (const [name, given] of [...hands, ...gifts]) {
        for (const { to, prop, held, at, except, rename } of given) {
          const values = ("local" in to ? tags.get(file)?.get(name)?.get(to.local) : undefined) ?? resolveNamed(modules, find, file, to);
          for (const target of values.filter(isComponent)) {
            const asked = wanted.get(`${target.file}\n${target.name}`);
            if (asked === undefined) continue;
            if (except !== undefined) {
              for (const one of asked) {
                const source = sourceName(one, rename);
                if (source !== undefined && !except.includes(source) && want(`${file}\n${name}`, source)) changed = true;
              }
              continue;
            }
            if (!asked.has(prop)) continue;
            const places = found.get(file) ?? new Map<string, GivenPlace>();
            found.set(file, places.set(`${at}\n${prop}`, { at, prop }));
            for (const source of held.props) if (want(`${file}\n${name}`, source)) changed = true;
          }
        }
      }
    }
  }
  return new Map([...found].map(([file, places]) => [file, [...places.values()]]));
}

// None for a tag that is no component of the site, and undefined for one the compiler cannot tell.
function targetsOf(tree: SourceFile, fn: ComponentFunction | undefined, opening: JsxTagged): readonly (Target | undefined)[] {
  const tag = jsxTagName(opening);
  if (isHostTag(opening) || tag.endsWith(".Provider")) return [];
  const spaced = inNamespace(tree, opening.tagName);
  if (spaced !== undefined) return [spaced];
  const named = isIdentifier(opening.tagName) ? (importedAs(tree, tag) ?? (componentFunctions(tree).has(tag) ? { local: tag } : undefined)) : undefined;
  if (named !== undefined && "specifier" in named && named.specifier === "statosphere") return [];
  return named === undefined ? [...((fn && heldTags(tree, fn, opening)) ?? [undefined]), ...(fn !== undefined && isHeldTag(tree, opening) ? [{ held: tag }] : [])] : [named];
}

interface Path {
  at?: number;
  next?: Path;
  before: Map<number, Path>;
}

function numbersOf(path: Path): number[] {
  const found: number[] = [];
  for (let one: Path | undefined = path; one?.at !== undefined; one = one.next) found.push(one.at);
  return found;
}

function usesOf(tree: SourceFile, fn: ComponentFunction, openings: readonly JsxTagged[]): { uses: Use[]; stands: Map<string, Stand[]> } {
  const { of, listOf } = originsIn(tree, fn);
  const startOf = emptyStart(tree, fn);
  const names = identifiersIn(fn);
  const tagged = new Map<JsxTagged, { targets: ReturnType<typeof targetsOf>; at: number; isNear: boolean }>();
  const taggedOf = (opening: JsxTagged) => {
    const found = tagged.get(opening) ?? { targets: targetsOf(tree, fn, opening), at: opening.getStart(), isNear: !isHostTag(opening) };
    tagged.set(opening, found);
    return found;
  };
  const holding = new Map<Node, readonly Identifier[]>();
  const holdersAt = (node: Node): readonly Identifier[] => {
    const found = holding.get(node) ?? holdersOf(fn, node);
    holding.set(node, found);
    return found;
  };
  const end: Path = { before: new Map() };
  const longer = (at: number, next: Path): Path => {
    const found = next.before.get(at) ?? { at, next, before: new Map<number, Path>() };
    next.before.set(at, found);
    return found;
  };
  const around = (node: Node, isPlace = false): Pick<Use, "when" | "within" | "paths"> => {
    const { when, within, paths } = aroundNew(node, new Set(), isPlace);
    return { when, within, paths: [...paths].map(numbersOf) };
  };
  const aroundNew = (node: Node, seen: Set<Node>, isPlace: boolean): Pick<Use, "when" | "within"> & { paths: ReadonlySet<Path> } => {
    if (seen.has(node)) return { when: [], within: [], paths: new Set([longer(untraced, end)]) };
    seen.add(node);
    const conditions = isPlace ? [] : conditionsAround(fn, node);
    const when = conditions.flatMap(of);
    const within: { target: Target | undefined; prop: string; at: number }[] = [];
    const nearer: number[] = [];
    const paths = new Set<Path>();
    for (let inner = node; inner !== fn; inner = inner.parent) {
      const { parent } = inner;
      const attribute = isJsxAttribute(parent) ? parent : undefined;
      const opening = attribute === undefined ? (isJsxElement(parent) && parent.openingElement !== inner ? parent.openingElement : undefined) : (attribute.parent.parent as JsxTagged);
      if (opening !== undefined) {
        const { targets, at, isNear } = taggedOf(opening);
        for (const target of targets) within.push({ target, prop: attribute === undefined ? "children" : jsxAttributeName(attribute), at });
        if (isNear) nearer.push(at);
      }
      if (conditions.length > 0 && isCallExpression(parent) && mapCallbackOf(parent) === inner && isPropertyAccessExpression(parent.expression)) when.push(...listOf(parent.expression.expression));
      const holders = holdersAt(inner);
      if (holders.length === 0) continue;
      for (const name of names) {
        if (!holders.some(({ text }) => text === name.text) || holders.includes(name)) continue;
        const other = aroundNew(name, seen, isPlace);
        when.push(...other.when);
        within.push(...other.within);
        for (const path of other.paths) paths.add(nearer.reduceRight((next, at) => longer(at, next), path));
      }
    }
    return { when, within, paths: paths.size === 0 ? new Set([nearer.reduceRight((next, at) => longer(at, next), end)]) : paths };
  };
  const stands = new Map<string, Stand[]>();
  const parameter = fn.parameters[0]?.name;
  const named = parameter !== undefined && isObjectBindingPattern(parameter) ? parameter.elements.filter(({ dotDotDotToken }) => dotDotDotToken === undefined).map(keyOfElement) : [];
  const isWhole = readBy(fn) === undefined;
  for (const id of openings.some(({ parent }) => isJsxElement(parent)) ? names : []) {
    const node = isPropertyAccessExpression(id.parent) && id.parent.expression === id ? id.parent : id;
    const prop = propAt(node);
    if (prop === undefined || isHandlerName(prop) || id.parent.parent === parameter || (isWhole && !named.includes(prop))) continue;
    const { within, paths } = around(node, true);
    stands.set(prop, [...(stands.get(prop) ?? []), { within, paths }]);
  }
  const uses = openings.flatMap((opening) => {
    const { targets, at } = taggedOf(opening);
    if (targets.length === 0) return [];
    const { parent } = opening;
    const sources = rowsAround(fn, opening);
    const row = sources.flatMap(listOf);
    const empty = sources.map(startOf);
    const found = around(isJsxElement(parent) && parent.openingElement === opening ? parent : opening);
    return targets.map((target) => ({ target, row, whole: row.length > 0 && isWholeUse(opening), inner: isInner(fn, opening), empty, opening: at, ...found }));
  });
  return { uses, stands };
}

function slotsOf(tree: SourceFile, fn: ComponentFunction, openings: readonly JsxTagged[]): Slot[] {
  const found: Slot[] = [];
  const { of } = originsIn(tree, fn, true);
  let plain: ReturnType<typeof originsIn> | undefined;
  for (const opening of openings) {
    const targets = targetsOf(tree, fn, opening);
    if (targets.length === 0) continue;
    const add = (prop: string, nodes: readonly Node[], texts: readonly Origin[] = []): void => {
      const jsx = nodes.some(holdsMarkup);
      const from = [...new Set(nodes.flatMap((node) => of(node)).flatMap((origin) => (origin.kind === "prop" ? [origin.name] : [])))];
      if (jsx || from.length > 0 || texts.length > 0) found.push(...targets.map((target) => ({ target, prop, jsx, texts, from })));
    };
    for (const attribute of opening.attributes.properties) {
      if (isJsxSpreadAttribute(attribute)) add("*", [attribute.expression]);
      else if (isJsxAttribute(attribute)) {
        const value = attributeValue(attribute);
        if (value !== undefined && !isStringLiteral(value)) add(jsxAttributeName(attribute), [value]);
      }
    }
    const { parent } = opening;
    if (!isJsxElement(parent) || parent.openingElement !== opening) continue;
    const texts = parent.children.flatMap((child) => {
      if (!isJsxExpression(child) || child.expression === undefined || holdsMarkup(child)) return [];
      plain ??= originsIn(tree, fn);
      return plain.of(child.expression);
    });
    add("children", parent.children, texts);
  }
  return found;
}

function rootsOf(tree: SourceFile): Pick<ModulePasses, "roots" | "rootless" | "lives" | "shapes"> {
  const roots = new Map<string, RootUse>();
  const rootless = new Map<string, LiveUse>();
  const lives = new Map<string, LiveUse>();
  const shapes = new Map<string, readonly Shape[]>();
  const local = new Map(componentFunctions(tree));
  walk(tree, (node) => {
    if (isComponentFunction(node, { pageModule: true }) && ![...local.values()].includes(node)) local.set(functionNameOf(node) ?? "", node);
    return undefined;
  });
  if (local.size === 0) return { roots, rootless, lives, shapes };
  const shared = sharedIn(tree);
  for (const [name, fn] of local) {
    const used = usedAsShared(fn, shared.candidates);
    const consumes = consumedBy(fn);
    const use: LiveUse = {
      contexts: contextsRead(tree, consumes),
      written: writtenIn(tree, writtenBy(fn)),
      live: livenessOf(fn, local) !== "static" || [...used].some((read) => shared.own.has(aliasedName(tree, read))),
      handlers: handlerImports(tree, fn),
      uses: importsOf(tree, used).map(({ read, ...entry }) => ({ ...entry, fields: read.includes(".") ? ["*"] : consumes.get(read) && [...(consumes.get(read) ?? [])] })),
    };
    const key = name === "" ? "default" : name;
    lives.set(key, use);
    shapes.set(key, shapesOf(tree, fn, originsIn(tree, fn).of));
    const openings = rootTagsOf(fn);
    if (openings.some((opening) => providedContext(opening) !== undefined && providedElement(opening) === undefined)) rootless.set(key, use);
    const targetsIn = (tags: readonly JsxTagged[]): Target[] => tags.flatMap((opening): Target[] => {
      const tag = jsxTagName(opening);
      if (providedContext(opening) !== undefined) return [];
      if (isHeldTag(tree, opening)) return [{ held: tag }];
      return isIdentifier(opening.tagName) ? [importedAs(tree, tag) ?? { local: tag }] : [];
    });
    const targets = targetsIn(openings);
    if (targets.length > 0) roots.set(key, { targets, chosen: rootLeaves(fn).length > 1 || targets.some((target) => "held" in target), ...use });
  }
  return { roots, rootless, lives, shapes };
}

function writtenIn(tree: SourceFile, found: ReturnType<typeof writtenBy>): LiveUse["written"] {
  const imports = importsOf(tree, new Set(found.keys()));
  return [
    ...contextsRead(tree, found).map(({ name, fields = [] }) => ({ target: { local: name }, fields })),
    ...imports.map(({ read, specifier, name }) => ({ target: { specifier, name }, fields: read.includes(".") ? ["*"] : [...(found.get(read) ?? [])] })),
  ];
}

function contextsRead(tree: SourceFile, consumed: ReturnType<typeof consumedBy>): ContextRead[] {
  const constants = new Map(moduleConstants(tree).map(({ name, value }) => [name, value]));
  return [...consumed].flatMap(([read, fields]) => {
    const name = aliasedName(tree, read);
    const value = constants.get(name);
    return value !== undefined && sharedOf(value)?.kind === "context" ? [{ name: exportedAs(tree, name), fields: [...fields] }] : [];
  });
}

function providesOf(tree: SourceFile, file: string, fn: ComponentFunction, openings: readonly JsxTagged[]): Provides[] {
  let origins: ReturnType<typeof originsIn> | undefined;
  return openings.flatMap((opening): Provides[] => {
    const tag = providedContext(opening);
    const attribute = tag === undefined ? undefined : findJsxAttribute(opening, "value");
    const given = attribute === undefined ? undefined : attributeValue(attribute);
    if (tag === undefined || !isIdentifier(tag) || given === undefined) return [];
    origins ??= originsIn(tree, fn);
    const { firstsOf, isState, of } = origins;
    const value = unwrapAll(given);
    const name = aliasedName(tree, tag.text);
    const fixed = !isObjectLiteralExpression(value) ? [] : value.properties.flatMap((entry) => {
      const found = entryOf(entry);
      return found !== undefined && isIdentifier(found.name) && !isState(unwrap(found.value)) ? [found.name.text] : [];
    });
    const from = (node: Node): Origin[] => of(node).filter((origin) => origin.kind !== "state" || origin.fixed !== true);
    const both = (node: Node): { from: Origin[]; first: Origin[] } => ({ from: from(node), first: firstsOf(node) });
    const fields = !isObjectLiteralExpression(value) ? [{ name: "*", ...both(given) }] : value.properties.map((entry) => {
      const found = entryOf(entry);
      return found === undefined || !isIdentifier(found.name) ? { name: "*", ...both(entry) } : { name: found.name.text, ...both(found.value), called: calledIn(tree, undefined, found.value, of) };
    });
    const constant = moduleConstants(tree).find((found) => found.name === name)?.value;
    const shared = constant === undefined ? undefined : sharedOf(constant);
    return [{ context: importedAs(tree, name) ?? { local: exportedAs(tree, name) }, live: shared?.kind === "context" && shared.live, place: placeOf(tree, file, opening, "value={…}"), fields, waits: waitsForSide(given), whole: !isObjectLiteralExpression(value), fixed, needs: propsNeeded(fn, opening), opening: opening.getStart() }];
  });
}

const isHandlerRune = (rune: string | undefined): boolean => rune !== undefined && ["$effect", "$client", "$resource"].includes(rune);

// Without a name it is a field of a context, where `on` has no meaning.
function calledIn(tree: SourceFile, name: string | undefined, value: Node, of: (node: Node) => Origin[]): Called | undefined {
  if (name !== undefined && isHandlerProp(name)) return undefined;
  const { written, props, unknown } = functionIn(value, undefined);
  const functions = importsAt(tree, unknown);
  const inner = unwrapAll(value);
  const fields = !written && (isIdentifier(inner) || isPropertyAccessExpression(inner)) ? of(inner).filter((origin) => "fields" in origin) : [];
  const from: Origin[] = [...props.map((prop) => ({ kind: "prop" as const, name: prop })), ...fields];
  // Children are markup unless the use itself names a function.
  if (name === "children" && !written && (from.length > 0 || functions.length === 0)) return undefined;
  return written || from.length + functions.length > 0 ? { written, writes: identifiersIn(value).some((id) => assignmentOf(id) !== undefined), props: from, functions } : undefined;
}

// `{children ? children(value) : value}` as the whole child of an element: the build calls the function, and its result may be markup.
function isBuiltChild(node: Node): boolean {
  if (!isJsxExpression(node.parent) || !isJsxElement(node.parent.parent) || !isHostTag(node.parent.parent.openingElement)) return false;
  const value = unwrap(node);
  return (isConditionalExpression(value) ? [value.whenTrue, value.whenFalse] : [value]).some((side) => calledProp(unwrap(side)) === "children");
}

function asksOf(tree: SourceFile, fn: ComponentFunction): Ask[] {
  const found: Ask[] = [];
  const { of } = originsIn(tree, fn);
  const builtIn = (node: Node): ReadonlySet<string> => {
    const called = new Set<string>();
    const others = new Set<string>();
    let isMade = false;
    walk(node, (inner) => {
      isMade ||= madeInRows.has(inner);
      return undefined;
    });
    for (const id of isMade ? identifiersIn(node) : []) {
      const read = isPropertyAccessExpression(id.parent) && id.parent.expression === id ? id.parent : id;
      if (isTested(read)) continue;
      const into = isCallExpression(read.parent) && read.parent.expression === read && madeInRows.has(read.parent) ? called : others;
      for (const origin of of(id)) if (origin.kind === "prop") into.add(origin.name);
    }
    return new Set([...called].filter((name) => !others.has(name)));
  };
  const add = (node: Node, always: boolean, beside = false): void => {
    const unasked = builtIn(node);
    const all = of(node).filter((origin) => (origin.kind !== "state" || origin.fixed !== true) && !(origin.kind === "prop" && unasked.has(origin.name)));
    const attribute = isJsxAttribute(node.parent?.parent) ? node.parent.parent : undefined;
    // What is handed on as it is, the child calls, or nobody.
    const isHandedOn = attribute !== undefined && !isHostTag(attribute.parent.parent as JsxTagged) && propAt(node) !== undefined;
    if (beside && all.length > 0 && !isHandedOn) all.push({ kind: "state", fixed: false });
    const from = isBuiltChild(node) && all.every(({ kind }) => kind !== "state") ? all.filter((origin) => origin.kind !== "prop" || origin.name !== "children") : all;
    if (from.some(({ kind }) => kind !== "state")) found.push({ always, beside, handed: isHandedOn, provides: isJsxAttribute(node.parent?.parent) && jsxAttributeName(node.parent.parent) === "value" && providedContext(node.parent.parent.parent.parent as JsxTagged) !== undefined, from });
  };
  // Whether a prop is given is no news to a use.
  const onlyTests = (node: Node): boolean =>
    identifiersIn(node).filter((id) => of(id).some(({ kind }) => kind === "prop")).every((id) => isTested(isPropertyAccessExpression(id.parent) && id.parent.expression === id ? id.parent : id));
  // A control, a row and a side that the component's own state shows are written before a push can bring anything. So is a component that it gives its state too.
  const isBeside = (node: Node): boolean => {
    const attribute = isJsxAttribute(node.parent) ? node.parent : undefined;
    const opening = attribute?.parent.parent as JsxTagged | undefined;
    const beside = opening === undefined || isHostTag(opening) ? [] : opening.attributes.properties.flatMap((other) => (other !== attribute && isJsxAttribute(other) ? (attributeValue(other) ?? []) : []));
    if (beside.some((value) => of(value).some(({ kind }) => kind === "state")) && !onlyTests(node)) return true;
    if (attribute !== undefined && isControl(jsxTagName(attribute.parent.parent as JsxTagged), jsxAttributeName(attribute))) return true;
    for (let outer = node.parent; outer !== fn; outer = outer.parent) if (isJsxExpression(outer) && outer.expression !== undefined && of(outer.expression).some(({ kind }) => kind === "state")) return true;
    return false;
  };
  walk(fn, (node) => {
    if (isHandlerRune(runeOf(node))) add(node, true);
    if (!isJsxExpression(node) || node.expression === undefined) return undefined;
    const attribute = isJsxAttribute(node.parent) ? node.parent : undefined;
    if (attribute !== undefined && isHandlerName(jsxAttributeName(attribute))) add(node.expression, true);
    else if (!functionIn(node.expression, undefined).written || isBeside(node)) add(node.expression, false, isBeside(node));
    return undefined;
  });
  return found;
}

// What the page has to hold for a constant that computes its value and for a function: the script has to tell whether the first push changes it.
function keepsOf(tree: SourceFile, fn: ComponentFunction, called: ReadonlySet<string>): Origin[] {
  const { of } = originsIn(tree, fn);
  const found: Origin[] = [];
  walk(fn, (node) => {
    const value = isVariableDeclaration(node) ? node.initializer : isFunctionDeclaration(node) ? node.body : undefined;
    if (value === undefined || runeOf(unwrap(value)) !== undefined || (isVariableDeclaration(node) && !computes(value))) return undefined;
    found.push(...of(value).filter((origin) => origin.kind === "prop" && !called.has(origin.name)));
    return undefined;
  });
  return found;
}

function sharedIn(tree: SourceFile): { own: Set<string>; candidates: Set<string> } {
  const own = new Set(moduleConstants(tree).filter(({ value }) => isLiveShared(sharedOf(value) as SharedFact | undefined)).map(({ name }) => name));
  return { own, candidates: new Set([...shareable(tree), ...own]) };
}

const isInner = (fn: ComponentFunction, node: Node): boolean => rowsAround(fn, node).length > 1;

const contextsOf = (tree: SourceFile): Set<string> => new Set(moduleConstants(tree).filter(({ value }) => (sharedOf(value) as SharedFact | undefined)?.kind === "context" && !isLiveShared(sharedOf(value) as SharedFact)).map(({ name }) => name));

function traitsOf(tree: SourceFile): (fn: ComponentFunction) => Traits {
  let shared: { own: Set<string>; candidates: Set<string>; built: Set<string> } | undefined;
  return (fn) => {
    const runes = new Set<string>();
    walk(fn, (node) => {
      const rune = runeOf(node);
      if (rune !== undefined) runes.add(rune);
      return undefined;
    });
    if (shared === undefined) {
      const [found, built] = [sharedIn(tree), contextsOf(tree)];
      shared = { ...found, built, candidates: new Set([...found.candidates, ...built]) };
    }
    const { own, built, candidates } = shared;
    const used = usedAsShared(fn, candidates);
    const reads = (names: ReadonlySet<string>): boolean => [...used].some((read) => names.has(aliasedName(tree, read)));
    return { instance: keepsInstance(fn), plain: wholeRow(fn) !== undefined && !takesUnnamed(fn), ends: runes.has("$effect") || runes.has("$resource") || reads(own), ids: runes.has("$id"), built: reads(built), uses: importsOf(tree, used) };
  };
}

function importsOf(tree: SourceFile, used: ReadonlySet<string>): { specifier: string; name: string; read: string }[] {
  return [...used].flatMap((read) => {
    const [space = "", member] = read.split(".");
    if (member === undefined) return valueImports(tree).filter((entry) => entry.local === aliasedName(tree, read)).map((entry) => ({ ...entry, read }));
    return namespaceImports(tree).filter((entry) => entry.local === space).map(({ specifier }) => ({ specifier, name: member, read }));
  });
}

function passesOf(tree: SourceFile, file: string, fn: ComponentFunction, openings: readonly JsxTagged[]): Pass[] {
  const found: Pass[] = [];
  let origins: ReturnType<typeof originsIn> | undefined;
  for (const opening of openings) {
    const tag = jsxTagName(opening);
    const target = importedAs(tree, tag) ?? { local: tag };
    const rowOf = (): Origin[] =>
      rowsAround(fn, opening).flatMap((source) => {
        origins ??= originsIn(tree, fn);
        return origins.listOf(source);
      });
    const given = givenBy(tree, opening, (spread) => placeOf(tree, file, opening, spread));
    const on = { target, whole: isWholeUse(opening), inner: isInner(fn, opening), hidden: isInSide(fn, opening), opening: opening.getStart(), given: given.names, spreads: given.spreads, handed: handedOn(opening), needs: propsNeeded(fn, opening) };
    for (const attribute of opening.attributes.properties) {
      if (isJsxSpreadAttribute(attribute)) {
        const base = propsBase(attribute.expression);
        if (base === undefined) continue;
        const { from, to } = base.rename ?? {};
        found.push({ ...on, prop: "", place: placeOf(tree, file, opening, from === undefined ? `{...${base.name}}` : slotUses.has(opening) ? undefined : `${to ?? "of"}={${from}}`), value: [], row: rowOf(), except: [...base.except, ...(from === undefined && to === undefined ? givenNames(opening) : [])], ...(base.rename !== undefined && { rename: base.rename }) });
        continue;
      }
      if (!isJsxAttribute(attribute)) continue;
      const prop = jsxAttributeName(attribute);
      const given = attributeValue(attribute);
      if (given === undefined || isStringLiteral(given) || prop === "key" || prop === "load" || (prop === "use" && slotUses.has(opening))) continue;
      const inner = unwrap(given);
      const own = optionalPropAt(given);
      const alone = own === undefined ? {} : { alone: own };
      const place = placeOf(tree, file, writerOf(opening, prop), `${partsOf(prop)[0]}={…}`);
      const { written, props, unknown, isValue } = handlerIn(attribute, undefined);
      const imported = importsAt(tree, unknown);
      const functions = imported.length === 0 ? {} : { functions: imported };
      const handlers: Origin[] = props.map((name) => ({ kind: "prop", name }));
      if (written || (props.length > 0 && !isValue)) {
        found.push({ ...on, prop, place, value: handlers, row: rowOf(), ...functions, ...(written && { handler: true }) });
        continue;
      }
      origins ??= originsIn(tree, fn);
      if (isValue) {
        found.push({ ...on, ...alone, prop, place, settledBy: settledBy(given), value: [...handlers, ...origins.of(given)], row: rowOf(), ...functions, ...(props.length === 0 && { handler: false }) });
        continue;
      }
      if (isJsx(inner)) continue;
      const called = calledIn(tree, prop, given, origins.of);
      const isName = origins.isFunctionName(inner);
      const value = origins.of(given);
      if (called !== undefined) found.push({ ...on, ...alone, prop, place, settledBy: settledBy(given), value, row: rowOf(), called, handler: false, ...(isName && { named: true }) });
      else if (!isName && value.length + imported.length > 0) found.push({ ...on, ...alone, prop, place, settledBy: settledBy(given), value, row: rowOf(), ...functions, ...(!isHandlerProp(prop) && { handler: false }) });
    }
  }
  return found;
}

function handedOn(opening: JsxTagged): Pass["handed"] {
  const { parent } = opening;
  const inner = isJsxElement(parent) && parent.openingElement === opening ? significant(parent.children).map(({ node }) => node) : [];
  const [only] = inner.length === 1 ? inner : [];
  const child = only !== undefined && isJsxExpression(only) ? only.expression : undefined;
  const entries = [...opening.attributes.properties.filter(isJsxAttribute).map((attribute) => ({ name: jsxAttributeName(attribute), value: attributeValue(attribute) })), { name: "children", value: child }];
  return entries.flatMap(({ name, value }) => {
    const from = value === undefined ? undefined : optionalPropAt(value);
    return from === undefined ? [] : [{ name, from }];
  });
}

function valuesOf(tree: SourceFile): Target[] {
  const own = componentFunctions(tree);
  return identifiersIn(tree).flatMap((id): Target[] => {
    const { parent } = id;
    const spaced = isPropertyAccessExpression(parent) && parent.expression === id ? inNamespace(tree, parent) : undefined;
    if (spaced !== undefined) return [spaced];
    if (!/^[A-Z]/.test(id.text) || ("tagName" in parent && parent.tagName === id) || isPropertyAccessExpression(parent) || own.get(id.text) === parent) return [];
    const imported = importedAs(tree, id.text);
    return imported !== undefined ? [imported] : own.has(id.text) ? [{ local: id.text }] : [];
  });
}

// The names of the props that a component reads, or undefined where it uses the object that holds them, or the rest of them.
function readBy(fn: ComponentFunction): string[] | undefined {
  const parameter = fn.parameters[0]?.name;
  if (parameter === undefined) return [];
  const elements = isObjectBindingPattern(parameter) ? parameter.elements : [];
  const names = elements.flatMap(({ propertyName, name, dotDotDotToken }) => {
    const key = propertyName ?? name;
    return dotDotDotToken === undefined && key !== undefined && (isIdentifier(key) || isStringLiteral(key)) ? [key.text] : [];
  });
  const holder = isIdentifier(parameter) ? parameter : elements.find(({ dotDotDotToken }) => dotDotDotToken !== undefined)?.name;
  if (holder === undefined || !isIdentifier(holder)) return names;
  const uses = identifiersIn(fn).filter((id) => id !== holder && id.text === holder.text);
  const read = uses.flatMap(({ parent }) => (isPropertyAccessExpression(parent) ? [parent.name.text] : []));
  return read.length < uses.length ? undefined : [...names, ...read];
}

// Whether it takes `children` out of its props and does not use them.
function leavesChildren(fn: ComponentFunction): boolean {
  const pattern = fn.parameters[0]?.name;
  const element = pattern !== undefined && isObjectBindingPattern(pattern) ? pattern.elements.find(({ propertyName, name }) => (propertyName ?? name)?.getText() === "children") : undefined;
  const name = element?.name;
  return name !== undefined && isIdentifier(name) && !identifiersIn(fn).some((id) => id !== name && id.text === name.text);
}

export function modulePasses(tree: SourceFile, file: string): ModulePasses {
  const openings = new Map<ComponentFunction, JsxTagged[]>();
  const placing = new Map<ComponentFunction, JsxTagged[]>();
  const loose: (Target | undefined)[] = [];
  const looseFeeds: LooseFeed[] = [];
  const held = new Map<string, Map<string, Held>>();
  const hands = new Map<string, Hand[]>();
  const slotted = new Map<string, string[]>();
  const shaped = new Map<string, string[]>();
  const slotTags = new Map<string, SlotTag[]>();
  const spare = new Map<string, readonly string[]>();
  const gifts = new Map<string, Hand[]>();
  const gives = new Map<string, Gift[]>();
  for (const opening of jsxOpenings(tree)) {
    if (isHostTag(opening)) continue;
    let fn: Node | undefined = opening.parent;
    while (fn !== undefined && !isComponentFunction(fn, { pageModule: true })) fn = fn.parent;
    const within = fn === undefined ? "" : (functionNameOf(fn as ComponentFunction) ?? "default");
    const elements = fn === undefined ? undefined : spares.get(fn);
    if (elements !== undefined) spare.set(within, [...elements].flatMap(([prop, found]) => found.flatMap((attributes) => attributes.filter(isJsxAttribute).map((attribute) => ownName(jsxAttributeName(attribute), prop)))));
    const handed = handsOf(tree, opening);
    const gift = givenBy(tree, opening, (spread) => placeOf(tree, file, opening, spread));
    if (gift.names.length + gift.spreads.length > 0) {
      const target = inNamespace(tree, opening.tagName) ?? importedAs(tree, jsxTagName(opening)) ?? { local: jsxTagName(opening) };
      gives.set(within, [...(gives.get(within) ?? []), { ...gift, opening: opening.getStart(), target, handed: handedOn(opening), written: namesWritten(tree, opening) }]);
    }
    if (handed.length > 0) hands.set(within, [...(hands.get(within) ?? []), ...handed]);
    const given = giftsOf(tree, opening);
    if (given.length > 0) gifts.set(within, [...(gifts.get(within) ?? []), ...given]);
    const element = slotUses.get(opening)?.prop;
    if (fn !== undefined && slotUses.has(opening)) slotTags.set(within, [...(slotTags.get(within) ?? []), { at: opening.getStart(), tag: jsxTagName(opening), prop: element, needs: propsNeeded(fn as ComponentFunction, opening), inside: isJsxElement(opening.parent) && opening.parent.openingElement === opening ? opening.parent.children.flatMap(originsIn(tree, fn as ComponentFunction).of) : [] }]);
    if (element !== undefined) slotted.set(within, [...(slotted.get(within) ?? []), element]);
    const isShadow = held.get(within)?.has(jsxTagName(opening)) === true && isInnerName(opening);
    if (fn !== undefined && isHeldTag(tree, opening) && !isShadow) held.set(within, (held.get(within) ?? new Map<string, Held>()).set(jsxTagName(opening), heldBy(tree, opening.tagName, calledTags.has(opening))));
    if (calledTags.has(opening) && !isShadow) for (const prop of held.get(within)?.get(jsxTagName(opening))?.props ?? []) shaped.set(within, [...(shaped.get(within) ?? []), prop]);
    if (fn === undefined) {
      const targets = targetsOf(tree, undefined, opening);
      loose.push(...targets);
      looseFeeds.push({ targets, gifts: controlGifts(opening, false, () => [""]) });
      continue;
    }
    placing.set(fn as ComponentFunction, [...(placing.get(fn as ComponentFunction) ?? []), opening]);
    if ((!isIdentifier(opening.tagName) && !slotUses.has(opening)) || opening.attributes.properties.length === 0) continue;
    const known = openings.get(fn as ComponentFunction);
    if (known === undefined) openings.set(fn as ComponentFunction, [opening]);
    else known.push(opening);
  }
  const takes = new Map<string, readonly string[] | undefined>();
  // A function that a use gives in place is no component where the build alone calls it.
  const readers = new Map([...placedFunctions(tree)].map(([fn, name]) => [name, fn as ComponentFunction]));
  const tucks = new Map<string, readonly Tuck[]>();
  const slots = new Map<string, readonly Slot[]>();
  const uses = new Map<string, readonly Use[]>();
  const stands = new Map<string, ReadonlyMap<string, readonly Stand[]>>();
  const provides = new Map<string, readonly Provides[]>();
  const traits = new Map<string, Traits>();
  const controls = new Map<string, ReadonlyMap<string, string>>();
  const feeds = new Map<string, readonly Feed[]>();
  const traitOf = traitsOf(tree);
  const leads = new Set<string>();
  const calls = new Map<string, Set<string>>();
  walk(tree, (node) => {
    if (!isComponentFunction(node, { pageModule: true })) return undefined;
    const parameter = node.parameters[0]?.name;
    const own = functionNameOf(node) ?? "default";
    const elements = parameter !== undefined && isObjectBindingPattern(parameter) ? parameter.elements : [];
    const whole = (parameter !== undefined && isIdentifier(parameter)) || elements.some(({ dotDotDotToken }) => dotDotDotToken !== undefined);
    const names = elements.flatMap(({ propertyName, name }) => {
      const key = propertyName ?? name;
      return key !== undefined && (isIdentifier(key) || isStringLiteral(key)) ? [key.text] : [];
    });
    takes.set(own, whole ? undefined : names);
    readers.set(own, node);
    traits.set(own, traitOf(node));
    for (const leaf of rootLeaves(node)) for (const name of propsNeeded(node, leaf.node)) leads.add(name);
    walk(node, (inner) => {
      const called = calledProp(inner);
      if (called === undefined) return undefined;
      leads.add(called);
      calls.set(own, new Set([...(calls.get(own) ?? []), called]));
      return undefined;
    });
    const controlled = parameter === undefined ? undefined : controlsOf(tree, node);
    if (controlled !== undefined && controlled.size > 0) controls.set(own, controlled);
    const fed = feedsOf(tree, node);
    if (fed.length > 0) feeds.set(own, [...(feeds.get(own) ?? []), ...fed]);
    const tucked = parameter === undefined ? [] : tucksOf(tree, node);
    if (tucked.length > 0) tucks.set(own, tucked);
    const placed = slotsOf(tree, node, placing.get(node) ?? []);
    if (placed.length > 0) slots.set(own, placed);
    const used = usesOf(tree, node, placing.get(node) ?? []);
    if (used.uses.length > 0) uses.set(own, used.uses);
    if (used.stands.size > 0) stands.set(own, used.stands);
    const provided = providesOf(tree, file, node, placing.get(node) ?? []);
    if (provided.length > 0) provides.set(own, provided);
    return undefined;
  });
  const components = new Map<string, Pass[]>();
  for (const [fn, inside] of openings) {
    const name = functionNameOf(fn) ?? "default";
    const found = passesOf(tree, file, fn, inside);
    if (found.length > 0) components.set(name, [...(components.get(name) ?? []), ...found]);
  }
  const asks = new Map<string, readonly Ask[]>();
  const keeps = new Map<string, readonly Origin[]>();
  walk(tree, (node) => {
    if (!isComponentFunction(node, { pageModule: true })) return undefined;
    const found = asksOf(tree, node);
    const name = functionNameOf(node) ?? "default";
    if (found.length > 0) asks.set(name, found);
    const kept = keepsOf(tree, node, calls.get(name) ?? new Set());
    if (kept.length > 0) keeps.set(name, kept);
    return undefined;
  });
  const imports = new Set(runtimeImports(tree));
  if (/\bimport\s*\(/.test(tree.text)) {
    walk(tree, (node) => {
      const [specifier] = isCallExpression(node) && node.expression.kind === SyntaxKind.ImportKeyword ? node.arguments : [];
      if (specifier !== undefined && isStringLiteral(specifier)) imports.add(specifier.text);
      return undefined;
    });
  }
  return { ...rootsOf(tree), placed: [...placedFunctions(tree).values()], components, gives, asks, keeps, leads: [...leads], calls, takes, reads: new Map([...readers].map(([name, fn]) => [name, readBy(fn)])), childless: new Set([...readers].flatMap(([name, fn]) => (leavesChildren(fn) ? [name] : []))), tucks, slots, uses, stands, traits, controls, provides, held, hands, slotted, shaped, slotTags, spare, gifts, feeds, looseFeeds, worded: slotted.size + gifts.size > 0 ? wordedIn(tree) : new Map(), loose, effects: /\$effect\b/.test(tree.text), values: valuesOf(tree), imports: [...imports], doubts: doubtsOf(tree) };
}

const isWorded = (name: string): boolean => name === "class" || name === "style";

function wordedIn(tree: SourceFile): Map<string, Set<string>> {
  const found = new Map<string, Set<string>>();
  for (const id of identifiersIn(tree)) {
    const node = isPropertyAccessExpression(id.parent) && id.parent.expression === id ? id.parent : id;
    const prop = propAt(node);
    if (prop === undefined || !isWorded(prop)) continue;
    let fn: Node = id;
    while (!isSourceFile(fn) && !isComponentFunction(fn, { pageModule: true })) fn = fn.parent;
    const name = isSourceFile(fn) ? "" : (functionNameOf(fn as ComponentFunction) ?? "default");
    found.set(name, (found.get(name) ?? new Set<string>()).add(prop));
  }
  return found;
}

const isDoubt = (value: Node | undefined): boolean => value !== undefined && mayBeUntold(value);

function doubtsOf(tree: SourceFile): { target: Target; prop: string }[] {
  return jsxOpenings(tree).flatMap((opening) => {
    if (isHostTag(opening)) return [];
    const props = opening.attributes.properties.flatMap((attribute) => {
      if (isJsxSpreadAttribute(attribute)) return propsBase(attribute.expression) === undefined ? ["*"] : [];
      return isJsxAttribute(attribute) && isDoubt(attributeValue(attribute)) ? [jsxAttributeName(attribute)] : [];
    });
    return props.length === 0 ? [] : targetsOf(tree, undefined, opening).flatMap((target) => (target === undefined ? [] : props.map((prop) => ({ target, prop }))));
  });
}

export type Find = (specifier: string, name: string, importer: string) => Fact | undefined;

const isBuiltContext = (fact: Fact | undefined): boolean => fact?.kind === "context" && !fact.live;

// Whether a row holds this use of a component whole. A component the compiler cannot follow is refused where it stands.
export function isWhole(modules: ReadonlyMap<string, ModulePasses>, find: Find, use: Pick<Use, "whole" | "inner">, to: string): boolean {
  const [file = "", name = ""] = to.split("\n");
  const traits = modules.get(file)?.traits.get(name);
  const uses = (holds: (fact: Fact | undefined) => boolean): boolean => traits?.uses.some((used) => holds(find(used.specifier, used.name, file))) === true;
  return use.whole || (traits !== undefined && (!traits.plain || traits.built || uses(isBuiltContext) || (use.inner && (traits.instance || traits.ends || uses(isLiveShared)))));
}

const isComponent = (candidate: Candidate): candidate is { file: string; name: string } => "file" in candidate;

const isElementGiven = ({ element }: Held) => (candidate: Candidate): GivenCandidate => (element === true ? { ...candidate, given: true } : candidate);

// What a tag can hold of what its props are given: an element is no function that it could call.
const asTag = ({ called }: Held, candidates: readonly GivenCandidate[]): Candidate[] => candidates.flatMap(({ given, ...candidate }) => (called === true && (given === true || "element" in candidate) ? [] : [candidate as Candidate]));

// Whether a name is longer than any that uses give each other, which only a component that ends up in itself makes.
export function lengthLimit(modules: ReadonlyMap<string, ModulePasses>): (name: string) => boolean {
  const all = [...modules.values()].flatMap(({ hands }) => [...hands.values()].flat());
  const dots = depthOf;
  const given = [...modules.values()].flatMap(({ gives, spare }) => [...[...gives.values()].flat().flatMap(({ names }) => names), ...[...spare.values()].flat()]);
  const limit = Math.max(1, ...new Set([...all.map(({ prop }) => dots(prop)), ...given.map(dots)])) + new Set(all.filter(({ except, rename }) => except !== undefined && rename?.to !== undefined).map(({ at }) => at)).size;
  return (name) => dots(name) > limit;
}

// The values of each tag that is held in a name: those its own text names, then those the site gives to the props it reads.
// `unknown` takes the tags that are given something the compiler cannot find.
function followTags(modules: ReadonlyMap<string, ModulePasses>, find: Find, unknown: Set<string>, given: Map<string, Map<string, Map<string, GivenCandidate>>>): SiteTags {
  if ([...modules.values()].every(({ held }) => held.size === 0)) return new Map();
  const resolve = (file: string, named: Named): Candidate[] => resolveNamed(modules, find, file, named);
  const own = (file: string, held: Held): Candidate[] => namedBy(modules, find, file, held);
  const unread = new Set<string>();
  const isTooLong = lengthLimit(modules);
  const passed = (key: string, { props }: Held): GivenCandidate[] => props.flatMap((prop) => [...(given.get(key)?.get(prop)?.values() ?? [])]);
  for (let changed = true; changed; ) {
    changed = false;
    const add = (key: string, prop: string, candidates: readonly GivenCandidate[]): void => {
      if (candidates.length === 0) return;
      const props = given.get(key) ?? new Map<string, Map<string, GivenCandidate>>();
      const known = props.get(prop) ?? new Map<string, GivenCandidate>();
      given.set(key, props.set(prop, known));
      for (const candidate of candidates) {
        const id = JSON.stringify(candidate);
        if (known.has(id)) continue;
        known.set(id, candidate);
        changed = true;
      }
    };
    for (const [file, module] of modules) {
      for (const [name, hands] of module.hands) {
        const key = `${file}\n${name}`;
        for (const { to, prop, held, except, rename } of hands) {
          const tag = "local" in to ? module.held.get(name)?.get(to.local) : undefined;
          const targets = (tag === undefined ? resolve(file, to) : [...own(file, tag), ...asTag(tag, passed(key, tag))]).filter(isComponent).map((target) => `${target.file}\n${target.name}`);
          for (const target of targets) {
            if (except === undefined) {
              const candidates = [...own(file, held).map(isElementGiven(held)), ...passed(key, held)];
              if (candidates.length === 0 && held.props.length === 0) unread.add(`${target}\n${prop}`);
              add(target, prop, candidates);
            }
            else for (const [handed, candidates] of [...(given.get(key) ?? [])]) {
              const name = except.includes(handed) ? undefined : renamed(handed, rename);
              if (name !== undefined && !isTooLong(name)) add(target, name, [...candidates.values()]);
            }
          }
        }
      }
    }
  }
  return new Map([...modules].flatMap(([file, module]) => (module.held.size === 0 ? [] : [[file, new Map([...module.held].map(([name, tags]) => [name, new Map([...tags].map(([tag, held]) => {
    const others = asTag(held, passed(`${file}\n${name}`, held)).map((candidate) => [JSON.stringify(candidate), candidate] as const).sort(([one], [other]) => (one < other ? -1 : 1));
    const isUnread = isEmpty(held) || held.components.some((named) => resolve(file, named).length === 0) || held.props.some((prop) => unread.has(`${file}\n${name}\n${prop}`));
    if (isUnread && others.length === 0 && own(file, held).length === 0) unknown.add(`${file}\n${name}\n${tag}`);
    return [tag, [...new Map([...own(file, held).map((candidate) => [JSON.stringify(candidate), candidate] as const), ...others]).values()]] as const;
  }))]))] as const])));
}

// Follows each use on its own through the components that pass a prop on, so that values which no use gives together make no form.
function followTogether(modules: ReadonlyMap<string, ModulePasses>, find: Find, tags: SiteTags, needed: SiteTags): SitePasses["together"] {
  const several = [...needed].flatMap(([file, components]) => [...components].flatMap(([name, held]) => (held.size > 1 ? [{ file, name, held }] : [])));
  if (several.length === 0) return new Map();
  const keyOf = (file: string, name: string): string => `${file}\n${name}`;
  const targetsOf = (file: string, name: string, to: Named): string[] => {
    const values = ("local" in to ? tags.get(file)?.get(name)?.get(to.local) : undefined) ?? resolveNamed(modules, find, file, to);
    return values.filter(isComponent).map((value) => keyOf(value.file, value.name));
  };
  const uses = new Map<string, { file: string; hands: readonly Hand[]; targets: readonly string[] }[]>();
  for (const [file, module] of modules) {
    for (const [name, hands] of module.hands) {
      const written = [...new Set(hands.map(({ at }) => at))].map((start) => hands.filter(({ at }) => at === start));
      uses.set(keyOf(file, name), written.map((found) => ({ file, hands: found, targets: targetsOf(file, name, (found[0] as Hand).to) })));
    }
  }
  const isTooLong = lengthLimit(modules);
  const needs = new Map(several.map(({ file, name, held }) => [keyOf(file, name), new Set([...held.keys()].flatMap((tag) => modules.get(file)?.held.get(name)?.get(tag)?.props ?? []))]));
  for (let changed = true; changed; ) {
    changed = false;
    for (const [key, found] of uses) {
      const known = new Set(needs.get(key));
      for (const { hands, targets } of found) {
        for (const wanted of targets.flatMap((target) => needs.get(target) ?? [])) {
          for (const { prop, held, except, rename } of hands) {
            if (except === undefined && wanted.has(prop)) for (const read of held.props) known.add(read);
            else if (except !== undefined) for (const read of wanted) {
              const name = sourceName(read, rename);
              if (name !== undefined && !except.includes(name) && !isTooLong(name)) known.add(name);
            }
          }
        }
      }
      if (known.size === (needs.get(key)?.size ?? 0)) continue;
      needs.set(key, known);
      changed = true;
    }
  }
  const valuesIn = (file: string, held: Held, given: Given): readonly (GivenCandidate | undefined)[] => {
    const passed = held.props.flatMap((prop) => given.get(prop) ?? []);
    if (held.called === true && passed.some((one) => one.given === true || "element" in one)) return [undefined];
    if (held.spare && passed.length > 0) return passed;
    const values = [...namedBy(modules, find, file, held).map(isElementGiven(held)), ...passed];
    const isWhole = held.sure && values.length > 0 && (held.spare || passed.length === held.props.length);
    return isWhole ? values : [...values, undefined];
  };
  const reached = new Map<string, Map<string, Given>>();
  const waiting: (readonly [string, Given])[] = [];
  const reach = (key: string, given: Given): void => {
    const known = reached.get(key) ?? new Map<string, Given>();
    reached.set(key, known);
    const id = JSON.stringify([...given].sort(([one], [other]) => (one < other ? -1 : 1)));
    if (known.has(id)) return;
    known.set(id, given);
    waiting.push([key, given]);
  };
  for (const key of new Set([...uses.keys(), ...needs.keys()])) reach(key, new Map());
  for (let next = waiting.pop(); next !== undefined; next = waiting.pop()) {
    const [key, given] = next;
    for (const { file, hands, targets } of uses.get(key) ?? []) {
      for (const target of new Set(targets)) {
        const wanted = needs.get(target);
        if (wanted === undefined) continue;
        const spread = new Map(hands.flatMap(({ except, rename }) => (except === undefined ? [] : [...given].flatMap(([prop, value]) => {
          const name = except.includes(prop) ? undefined : renamed(prop, rename);
          return name !== undefined && wanted.has(name) ? [[name, value] as const] : [];
        }))));
        const isReplaced = (prop: string, order: number): boolean => hands.some((later) => later.except !== undefined && later.order > order && [...given.keys()].some((name) => later.except?.includes(name) !== true && renamed(name, later.rename) === prop));
        const choices = hands.filter(({ prop, except, order }) => except === undefined && wanted.has(prop) && !isReplaced(prop, order)).map(({ prop, held }) => [prop, valuesIn(file, held, given)] as const);
        for (const found of product(choices, spread)) reach(target, found);
      }
    }
  }
  const found = new Map<string, Map<string, readonly ReadonlyMap<string, number>[]>>();
  for (const { file, name, held } of several) {
    const together = new Map<string, ReadonlyMap<string, number>>();
    const choices = [...held].map(([tag, values]) => ({ tag, text: modules.get(file)?.held.get(name)?.get(tag), places: new Map(values.map((value, place) => [JSON.stringify(value), place])) }));
    for (const given of reached.get(keyOf(file, name))?.values() ?? []) {
      const chosen = choices.map(({ tag, text, places }) => [tag, text === undefined ? [undefined] : valuesIn(file, text, given).map((value) => value && places.get(JSON.stringify(asTag(text, [value])[0])))] as const);
      for (const places of product(chosen)) together.set(JSON.stringify([...places]), places);
    }
    const sorted = [...together].sort(([one], [other]) => (one < other ? -1 : 1)).map(([, places]) => places);
    found.set(file, (found.get(file) ?? new Map<string, readonly ReadonlyMap<string, number>[]>()).set(name, sorted));
  }
  return found;
}

const product = <Value>(choices: readonly (readonly [string, readonly (Value | undefined)[]])[], from: ReadonlyMap<string, Value> = new Map()): ReadonlyMap<string, Value>[] =>
  choices.reduce<ReadonlyMap<string, Value>[]>((found, [key, values]) => found.flatMap((known) => values.map((value) => (value === undefined ? known : new Map([...known, [key, value]])))), [from]);

function resolveNamed(modules: ReadonlyMap<string, ModulePasses>, find: Find, file: string, named: Named): Candidate[] {
  if ("local" in named) return modules.get(file)?.takes.has(named.local) === true || modules.get(file)?.placed.includes(named.local) === true ? [{ file, name: named.local }] : [];
  const fact = find(named.specifier, named.name, file);
  if (fact?.kind === "component") return [{ file: fact.file, name: fact.name }];
  return fact !== undefined && "makes" in fact && fact.makes !== undefined ? [fact.makes] : [];
}

const namedBy = (modules: ReadonlyMap<string, ModulePasses>, find: Find, file: string, { components, elements }: Held): Candidate[] =>
  [...components.flatMap((named) => resolveNamed(modules, find, file, named)), ...elements.map((element) => ({ element }))];

function unusedIn(modules: ReadonlyMap<string, ModulePasses>, find: Find): ReadonlySet<string> {
  const named = new Set<string>();
  const imported = new Set<string>();
  const name = (file: string, target: Target | undefined): void => {
    if (target === undefined || "held" in target) return;
    for (const { file: from, name: own } of "file" in target ? [target] : resolveNamed(modules, find, file, target).filter(isComponent)) {
      named.add(`${from}\n${own}`);
      if (from !== file) imported.add(from);
    }
  };
  for (const [file, { uses, loose, values }] of modules) {
    for (const target of [...[...uses.values()].flat().map(({ target }) => target), ...loose, ...values]) name(file, target);
  }
  return new Set([...modules].flatMap(([file, { asks }]) => (imported.has(file) ? [...asks.keys()].map((own) => `${file}\n${own}`).filter((key) => !named.has(key)) : [])));
}

// `late` holds the components that the build may render before their props have a value.
export function followPasses(modules: ReadonlyMap<string, ModulePasses>, find: Find, late: ReadonlySet<string> = new Set()): SitePasses & Reached {
  interface Edge extends Pass {
    file: string;
    // Empty for the elements a tag may hold.
    to: string;
    tag?: string;
  }
  const unknown = new Set<string>();
  const heldBy = new Map<string, Map<string, Map<string, GivenCandidate>>>();
  const tags = followTags(modules, find, unknown, heldBy);
  const chosen = new Set<string>();
  const edges = new Map<string, Edge[]>();
  const keyOf = (file: string, name: string): string => `${file}\n${name}`;
  for (const [file, { components }] of modules) {
    for (const [name, passes] of components) {
      edges.set(
        keyOf(file, name),
        passes.flatMap((pass): Edge[] => {
          const tag = "local" in pass.target ? pass.target.local : "";
          const held = tags.get(file)?.get(name)?.get(tag);
          if (held !== undefined) return [{ ...pass, file, to: "", tag }, ...held.filter(isComponent).map((found) => ({ ...pass, file, to: keyOf(found.file, found.name), tag }))];
          if (!("specifier" in pass.target)) return "local" in pass.target ? [{ ...pass, file, to: keyOf(file, pass.target.local) }] : [];
          const fact = find(pass.target.specifier, pass.target.name, file);
          return fact?.kind === "component" ? [{ ...pass, file, to: keyOf(fact.file, fact.name) }] : [];
        }),
      );
    }
  }
  const order: string[] = [];
  const seen = new Set<string>();
  const visit = (key: string): void => {
    if (seen.has(key)) return;
    seen.add(key);
    for (const { to } of edges.get(key) ?? []) visit(to);
    order.unshift(key);
  };
  for (const key of edges.keys()) visit(key);

  const contexts = new Map<string, { file: string; name: string; followed: boolean; place: string; fields: Map<string, string>; fixed: Map<string, string>; first: Set<string>; unread: Set<string>; written: Set<string>; functions: Map<string, { place: string; readers: Set<string> }>; asked: ReadonlySet<string>; apart: Set<string>; parts: Map<string, Tags> }>();
  interface FoundContext {
    file: string;
    name: string;
    built: boolean;
    key: string;
  }
  const contextsOf = new Map<string, { own: Map<string, FoundContext>; imported: Map<string, Map<string, FoundContext | undefined>> }>();
  const contextOf = (file: string, target: Target): FoundContext | undefined => {
    if (!("local" in target) && !("specifier" in target)) return undefined;
    const known = contextsOf.get(file) ?? { own: new Map<string, FoundContext>(), imported: new Map<string, Map<string, FoundContext | undefined>>() };
    contextsOf.set(file, known);
    if ("local" in target) {
      const found = known.own.get(target.local) ?? { file, name: target.local, built: true, key: `context\n${keyOf(file, target.local)}` };
      known.own.set(target.local, found);
      return found;
    }
    const from = known.imported.get(target.specifier) ?? new Map<string, FoundContext | undefined>();
    known.imported.set(target.specifier, from);
    if (from.has(target.name)) return from.get(target.name);
    const fact = find(target.specifier, target.name, file);
    const found = fact?.kind === "context" ? { file: fact.file, name: fact.name, built: !fact.live, key: `context\n${keyOf(fact.file, fact.name)}` } : undefined;
    from.set(target.name, found);
    return found;
  };
  const under = new Map<string, Map<string, Tags>>();
  const searched = new Set<string>();
  const isApart = (context: string, key: string): boolean => searched.has(context) && under.get(context)?.has(key) !== true;
  const followedField = (file: string, target: Target, fields: readonly string[], reader?: string): string | undefined => {
    const found = fields.length === 0 ? undefined : contextOf(file, target);
    if (found !== undefined && reader !== undefined && isApart(found.key, reader)) return undefined;
    const moves = found && contexts.get(keyOf(found.file, found.name));
    return fields.map((field) => statePlace(moves, field)).find((place) => place !== undefined);
  };
  const idsOf = (candidates: Iterable<Candidate>): string[] => [...candidates].filter(isComponent).map((one) => keyOf(one.file, one.name));
  const handings = [...modules].flatMap(([file, { hands }]) => [...hands].flatMap(([name, found]) => found.map(({ to, prop, held, except, rename }) => {
    const key = keyOf(file, name);
    const targets = idsOf(("local" in to ? tags.get(file)?.get(name)?.get(to.local) : undefined) ?? resolveNamed(modules, find, file, to));
    const sources = except === undefined ? held.props : [...(heldBy.get(key)?.keys() ?? [])].filter((source) => !except.includes(source));
    return { targets, pairs: sources.flatMap((source) => {
      const given = except === undefined ? prop : renamed(source, rename);
      return given === undefined ? [] : [{ given, source: `${key}\n${source}` }];
    }) };
  }))).filter(({ targets, pairs }) => targets.length > 0 && pairs.length > 0);
  const leadingTo = (props: (module: ModulePasses) => Iterable<readonly [name: string, props: readonly string[]]>): Set<string> => {
    const all = new Set<string>([...modules].flatMap(([file, module]) => [...props(module)].flatMap(([name, own]) => own.map((prop) => `${keyOf(file, name)}\n${prop}`))));
    for (let size = all.size === 0 ? 0 : -1; size !== all.size; ) {
      size = all.size;
      for (const { targets, pairs } of handings) for (const { given, source } of pairs) if (!all.has(source) && targets.some((target) => all.has(`${target}\n${given}`))) all.add(source);
    }
    return all;
  };
  const shaped = leadingTo(({ shaped: own }) => own);
  const called = leadingTo(({ calls }) => [...calls].map(([name, own]) => [name, [...own]] as const));
  const drawn = new Set([...leadingTo(({ held }) => [...held].map(([name, own]) => [name, [...own.values()].flatMap(({ props }) => [...props])] as const))].filter((one) => !called.has(one)));
  // The props and the fields that the browser calls, by component or context.
  const browserCalls = new Map<string, Set<string>>();
  // What a use has to pass for the browser to call it there.
  const calledIf = { state: 1, any: 2, always: 3 };
  const levels = new Map<string, number>();
  const calledUnder = new Map<string, Set<string>>();
  const ask = (key: string, name: string, level: number, within: Iterable<string> = []): boolean => {
    const one = `${key}\n${name}`;
    if (name === "*" || drawn.has(one)) return false;
    const known = calledUnder.get(one) ?? new Set<string>();
    const more = [...within].filter((context) => !known.has(context));
    if ((levels.get(one) ?? 0) >= level && more.length === 0) return false;
    browserCalls.set(key, (browserCalls.get(key) ?? new Set<string>()).add(name));
    levels.set(one, Math.max(levels.get(one) ?? 0, level));
    if (more.length > 0) calledUnder.set(one, new Set([...known, ...more]));
    return true;
  };
  const isAlways = (key: string, name: string): boolean => levels.get(`${key}\n${name}`) === calledIf.always;
  const contextKey = (file: string, target: Target): string | undefined => {
    const found = contextOf(file, target);
    return found?.built === true ? found.key : undefined;
  };
  const askFor = (key: string, file: string, origins: readonly Origin[], level: number, inContext = calledIf.always, within: Iterable<string> = []): boolean => {
    let isNew = false;
    for (const origin of origins) {
      if (origin.kind === "prop") isNew = ask(key, origin.name, level, within) || isNew;
      if (origin.kind !== "context" && origin.kind !== "import") continue;
      const context = (origin.fields ?? []).length === 0 ? undefined : contextKey(file, origin.kind === "context" ? { local: origin.name } : origin);
      if (context !== undefined) for (const field of origin.fields ?? []) {
        isNew = ask(context, field, inContext) || isNew;
        const readers = askers.get(`${context}\n${field}`) ?? new Set<string>();
        askers.set(`${context}\n${field}`, readers.add(key));
      }
    }
    return isNew;
  };
  const askers = new Map<string, Set<string>>();
  const calledWith = new Map<string, Map<string, Set<string>>>();
  const functionField = (file: string, origins: readonly Origin[]): string | undefined => {
    for (const origin of origins) {
      const found = origin.kind === "context" || origin.kind === "import" ? contextOf(file, origin.kind === "context" ? { local: origin.name } : origin) : undefined;
      const functions = found && contexts.get(keyOf(found.file, found.name))?.functions;
      const place = "fields" in origin ? origin.fields?.map((field) => functions?.get(field)?.place).find((one) => one !== undefined) : undefined;
      if (place !== undefined) return place;
    }
    return undefined;
  };
  // A field that no component reads has nobody to follow it.
  const wanted = new Map<string, Set<string>>();
  for (const [file, { lives }] of modules) {
    for (const { contexts: own, uses } of lives.values()) {
      for (const [target, fields] of [...own.map(({ name, fields }) => [{ local: name }, fields] as const), ...uses.map(({ specifier, name, fields }) => [{ specifier, name }, fields ?? []] as const)]) {
        const found = fields.length === 0 ? undefined : contextOf(file, target);
        if (found === undefined) continue;
        const key = keyOf(found.file, found.name);
        wanted.set(key, new Set([...(wanted.get(key) ?? []), ...fields]));
      }
    }
  }
  const isWanted = ({ file, name }: { file: string; name: string }, field: string, whole: boolean): boolean => {
    const fields = wanted.get(keyOf(file, name));
    if (fields === undefined || whole) return fields !== undefined;
    return fields.has("*") || (field === "*" ? fields.size > (fields.has("?") ? 1 : 0) : fields.has(field));
  };
  const provided = [...modules].flatMap(([file, { provides }]) =>
    [...provides].flatMap(([name, found]) => found.flatMap((provider) => {
      const context = contextOf(file, provider.context);
      return context === undefined ? [] : [{ file, key: keyOf(file, name), provider, context }];
    })),
  );
  const movesOf = ({ file, name }: { file: string; name: string }, place: string) => {
    const known = contexts.get(keyOf(file, name)) ?? { file, name, followed: false, place, fields: new Map<string, string>(), fixed: new Map<string, string>(), first: new Set<string>(), unread: new Set<string>(), written: new Set<string>(), functions: new Map<string, { place: string; readers: Set<string> }>(), asked: browserCalls.get(`context\n${keyOf(file, name)}`) ?? new Set<string>(), apart: new Set<string>(), parts: new Map<string, Tags>() };
    contexts.set(keyOf(file, name), known);
    return known;
  };
  const isTooLong = lengthLimit(modules);
  const live = new Map<string, Map<string, Follow>>();
  const asked = new Set([...modules.values()].flatMap(({ components, provides, leads }) => [...leads, ...[...[...components.values()].flat(), ...[...provides.values()].flat()].flatMap(({ needs }) => needs)]));
  for (let size = -1; size !== asked.size; ) {
    size = asked.size;
    for (const { handed, rename } of [...edges.values()].flat()) {
      for (const { name, from } of handed) if (asked.has(name)) asked.add(from);
      for (const name of rename === undefined ? [] : [...asked]) {
        const source = sourceName(name, rename);
        if (source !== undefined && !isTooLong(source)) asked.add(source);
      }
    }
  }
  const inOrder = [...asked].sort();
  const givenWith = (names: readonly string[]): string => {
    const given = new Set(names);
    return inOrder.filter((name) => given.has(name)).join(" ");
  };
  const reachedBy = (file: string, target: Target): Candidate[] => ("held" in target ? [] : "file" in target ? [target] : resolveNamed(modules, find, file, target));
  // Every prop that some use may give a component. One that is handed around as a value may be given anything.
  const may = new Map<string, Set<string>>([...modules].flatMap(([file, { values }]) => values.flatMap((value) => reachedBy(file, value)).filter(isComponent).map((found) => [keyOf(found.file, found.name), new Set(asked)] as const)));
  const values: ReadonlySet<string> = new Set(may.keys());
  const handedBy = ({ except, rename }: GivenSpread, names: Iterable<string>): string[] => [...names].flatMap((name) => (except.includes(name) ? [] : (renamed(name, rename) ?? [])));
  const heldIn = (key: string, spread: GivenSpread, from: ReadonlyMap<string, ReadonlySet<string>> = may): string[] => handedBy(spread, spread.own ? (from.get(key) ?? []) : asked);
  const isGiven = (key: string, name: string, handed: Pass["handed"], from: ReadonlyMap<string, ReadonlySet<string>> = may): boolean => handed.every((prop) => prop.name !== name || from.get(key)?.has(prop.from) === true);
  // Adds what each use gives, with what the component around it hands on, until nothing is new.
  const hand = (all: Map<string, Set<string>>, counts: (key: string, to: string) => boolean): void => {
    for (let changed = asked.size > 0; changed; ) {
      changed = false;
      for (const [file, { gives }] of modules) {
        for (const [name, gifts] of gives) {
          const key = keyOf(file, name);
          for (const { target, names, spreads, handed } of gifts) {
            const held = "local" in target ? tags.get(file)?.get(name)?.get(target.local) : undefined;
            const given = [...names.filter((one) => asked.has(one) && isGiven(key, one, handed, all)), ...spreads.flatMap((spread) => heldIn(key, spread, all))];
            for (const found of held ?? reachedBy(file, target)) {
              if (!isComponent(found) || !counts(key, keyOf(found.file, found.name))) continue;
              const to = keyOf(found.file, found.name);
              const known = all.get(to) ?? new Set<string>();
              const { size } = known;
              for (const one of given) known.add(one);
              all.set(to, known);
              if (known.size > size) changed = true;
            }
          }
        }
      }
    }
  };
  hand(may, () => true);
  const held = new WeakMap<GivenSpread, Map<string, readonly string[]>>();
  const mayHold = (key: string, spread: GivenSpread): readonly string[] => {
    const known = held.get(spread) ?? new Map<string, readonly string[]>();
    held.set(spread, known);
    const found = known.get(key) ?? heldIn(key, spread);
    known.set(key, found);
    return found;
  };
  // What makes a value follow: the place that gives it to this component, or `ownState` for its state, a store and a live context.
  const causeOf = (key: string, file: string, needs: readonly string[], origins: readonly Origin[], handler = false): string | undefined => {
    for (const origin of origins) {
      if (origin.kind === "prop") {
        const follow = live.get(key)?.get(origin.name);
        if (follow !== undefined && (handler ? follow.handler : followsState(follow)) && !isFixedTest(origin, follow) && isReached(follow, needs)) return follow.place;
      } else if (!handler) {
        const place = origin.kind === "state" ? ownState : followedField(file, origin.kind === "context" ? { local: origin.name } : origin, origin.fields ?? [], key);
        if (place !== undefined) return place;
        if (origin.kind === "import" && isLiveShared(find(origin.specifier, origin.name, file))) return ownState;
      }
    }
    return handler ? functionField(file, origins) : undefined;
  };
  const follows = (...given: Parameters<typeof causeOf>): boolean => causeOf(...given) !== undefined;
  // Whether all that it reads of state keeps its value in every use.
  const isStill = (key: string, file: string, needs: readonly string[], origins: readonly Origin[]): boolean =>
    origins.every((origin) => (origin.kind === "prop" && live.get(key)?.get(origin.name)?.echo === true) || !follows(key, file, needs, [origin]));
  const chained = (place: string, cause: string | undefined, handler: boolean): string => (cause === undefined || cause === ownState ? place : `${place}, which takes ${handler ? "the handler" : "state"} from ${cause}`);
  const isTaken = (key: string, prop: string): boolean => {
    const [file = "", name = ""] = key.split("\n");
    const takes = modules.get(file)?.takes;
    return takes?.has(name) === true && takes.get(name)?.includes(prop) !== false;
  };
  const hasSlots = [...modules.values()].some(({ slotted }) => slotted.size > 0);
  const hasTags = hasSlots || [...modules.values()].some(({ shaped }) => shaped.size > 0);
  const named = new Map<string, { written: readonly WrittenName[]; vague: readonly GivenSpread[] }>(hasTags ? [...modules].flatMap(([file, { gives }]) => [...gives].flatMap(([name, gifts]) => gifts.map(({ opening, spreads, written }) => [`${keyOf(file, name)}\n${opening}`, { written, vague: spreads.filter(({ own }) => !own) }] as const))) : []);
  const handsAt = new Map<string, Hand[]>();
  if (hasTags) for (const [file, { hands }] of modules) for (const [name, all] of hands) for (const hand of all) {
    const at = `${keyOf(file, name)}\n${hand.at}`;
    handsAt.set(at, [...(handsAt.get(at) ?? []), hand]);
  }
  type Sources = readonly { prop: string; ids: readonly string[]; from: readonly string[] }[];
  const sourcesOf = new Map<string, Map<number, Map<string, Sources>>>();
  const sourcesAt = (key: string, file: string, opening: number, to: string): Sources => {
    const ofKey = sourcesOf.get(key) ?? new Map<number, Map<string, Sources>>();
    sourcesOf.set(key, ofKey);
    const ofUse = ofKey.get(opening) ?? new Map<string, Sources>();
    ofKey.set(opening, ofUse);
    const known = ofUse.get(to);
    if (known !== undefined) return known;
    const at = `${key}\n${opening}`;
    const hands = handsAt.get(at) ?? [];
    const use = named.get(at);
    const found = [...(heldBy.get(to)?.keys() ?? [])].flatMap((prop) => {
      const last = use?.written.filter(({ name }) => name === prop).at(-1);
      const written = hands.filter((hand) => hand.except === undefined && hand.prop === prop && hand.order === last?.order);
      const isSeen = use?.vague.some(({ except }) => !except.includes(prop)) !== true && written.every(({ held }) => held.open !== true) && (written.length > 0 || last === undefined || last.isSettled);
      if (!isSeen && shaped.has(`${to}\n${prop}`)) return [];
      const from = hands.flatMap(({ except, rename, order }) => {
        const name = except === undefined || order < (last?.order ?? 0) ? undefined : sourceName(prop, rename);
        return name === undefined || except?.includes(name) === true ? [] : [name];
      });
      return [{ prop, ids: written.flatMap(({ held }) => [...idsOf(namedBy(modules, find, file, held))]), from: [...written.flatMap(({ held }) => held.props), ...from] }];
    });
    ofUse.set(to, found);
    return found;
  };
  const tagsOfAny = new WeakMap<object, Tags>();
  // The components that one use gives in the props of `to` that hold a tag, where what it passes came with `from`.
  const tagsAt = (key: string, file: string, opening: number, to: string, from: Tags | undefined): Tags | undefined => {
    if (!hasTags) return undefined;
    const sources = sourcesAt(key, file, opening, to);
    const known = from === undefined ? tagsOfAny.get(sources) : undefined;
    if (known !== undefined) return known;
    const given = (prop: string): Iterable<string> => from?.get(prop) ?? idsOf(heldBy.get(key)?.get(prop)?.values() ?? []);
    const found = new Map(sources.map((one) => [one.prop, new Set([...one.ids, ...one.from.flatMap((name) => [...given(name)])])]));
    if (from === undefined) tagsOfAny.set(sources, found);
    return found;
  };
  // The same for what a component takes back from the one it gives its props to.
  const tagsBehind = (key: string, { to, tag, except, rename }: Edge, from: Tags | undefined): Tags | undefined => {
    if (!hasTags) return undefined;
    const held = tag === undefined || tag === "" ? [] : slotProps(key, tag);
    return new Map([...(heldBy.get(key)?.keys() ?? [])].flatMap((prop) => {
      if (held.includes(prop)) return [[prop, new Set([to])] as const];
      const name = except?.includes(prop) === true ? undefined : renamed(prop, rename);
      const known = name === undefined ? undefined : from?.get(name);
      return known === undefined ? [] : [[prop, known] as const];
    }));
  };
  const calledIn = (key: string, tag: string): boolean => slotProps(key, tag).some((prop) => shaped.has(`${key}\n${prop}`));
  const slotProps = (key: string, tag: string): readonly string[] => {
    const [file = "", name = ""] = key.split("\n");
    const module = modules.get(file);
    const slotted = [...(module?.slotted.get(name) ?? []), ...(module?.shaped.get(name) ?? [])];
    return slotted.length === 0 ? [] : (module?.held.get(name)?.get(tag)?.props ?? []).filter((prop) => slotted.includes(prop));
  };
  // Whether `<Slot>` may write this component in a use that passes what came with `from`.
  const isWith = (key: string, { file, to, tag }: Edge, from: Tags | undefined): boolean => {
    const props = from === undefined || to === "" || tag === undefined ? [] : slotProps(key, tag);
    if (props.length === 0 || props.some((prop) => from?.get(prop)?.has(to) !== false)) return true;
    const own = modules.get(file)?.held.get(key.split("\n")[1] ?? "")?.get(tag ?? "");
    return own !== undefined && idsOf(namedBy(modules, find, file, own)).includes(to);
  };
  const targetsAt = (file: string, name: string, to: Target): string[] => {
    const held = "held" in to ? to.held : "local" in to ? to.local : undefined;
    return idsOf((held === undefined ? undefined : tags.get(file)?.get(name)?.get(held)) ?? reachedBy(file, to));
  };
  const madeParts = new Map<string, readonly string[]>();
  const madeBy = (key: string): readonly string[] => {
    const found = madeParts.get(key) ?? [...(heldBy.get(key)?.keys() ?? [])].filter((prop) => shaped.has(`${key}\n${prop}`));
    madeParts.set(key, found);
    return found;
  };
  const tagsUnder = (context: string, key: string): Tags => under.get(context)?.get(key) ?? new Map(madeBy(key).map((prop) => [prop, new Set<string>()] as const));
  const tagsBy = (key: string, file: string, needs: readonly string[], origins: readonly Origin[], handler: boolean): Tags | undefined => {
    if (!hasTags) return undefined;
    const found: (Tags | undefined)[] = [];
    for (const origin of origins) {
      const follow = origin.kind === "prop" ? live.get(key)?.get(origin.name) : undefined;
      if (causeOf(key, file, needs, [origin], handler) === undefined) continue;
      const context = handler || (origin.kind !== "context" && origin.kind !== "import") ? undefined : contextKey(file, origin.kind === "context" ? { local: origin.name } : origin);
      found.push(context !== undefined && shaped.size > 0 ? tagsUnder(context, key) : follow?.echo === true ? follow.allTags : follow?.tags);
    }
    return joinTags(found);
  };
  const add = (key: string, prop: string, follow: Follow): boolean => {
    const props = live.get(key) ?? new Map<string, Follow>();
    const known = props.get(prop);
    if (follow.handler && !isTaken(key, prop)) return false;
    const given = new Set([...(known?.given ?? []), ...follow.given]);
    const isKnown = known !== undefined && (known.handler || !follow.handler) && (follow.moves !== true || known.moves === true);
    const settled = follow.settled && known?.settled !== false;
    const echo = follow.echo === true && known?.echo !== false;
    const all = "allTags" in follow ? follow.allTags : follow.tags;
    const allTags = known === undefined ? all : joinTags([known.allTags, all]);
    // What gives it state says which parts it reaches as state, and a use where it keeps its value says nothing of that.
    const tags = known === undefined || (known.echo === true && follow.echo !== true) ? follow.tags : known.echo !== true && follow.echo === true ? known.tags : joinTags([known.tags, follow.tags]);
    if (isKnown && given.size === known.given.size && settled === known.settled && echo === known.echo && sizeOf(tags) === sizeOf(known.tags) && sizeOf(allTags) === sizeOf(known.allTags)) return false;
    const doubts = new Map([...(follow.doubts ?? []), ...(known?.doubts ?? [])]);
    live.set(key, props.set(prop, { ...(isKnown ? known : follow), given, settled, echo, tags, allTags, ...(doubts.size > 0 && { doubts }) }));
    return true;
  };
  // The names that some use gives a component in its text, by way of the spreads that hand them on. `title/render` is one of a given element.
  const owned = new Map<string, Set<string>>([...modules].flatMap(([file, { spare }]) => [...spare].map(([name, own]) => [keyOf(file, name), new Set(own)] as const)));
  for (let changed = hasSlots; changed; ) {
    changed = false;
    for (const [file, { gives }] of modules) for (const [name, gifts] of gives) for (const { target, names, spreads } of gifts) {
      const key = keyOf(file, name);
      const held = "local" in target ? tags.get(file)?.get(name)?.get(target.local) : undefined;
      const given = [...names, ...spreads.filter(({ own }) => own).flatMap((spread) => handedBy(spread, owned.get(key) ?? []))].filter((one) => !isTooLong(one));
      for (const to of idsOf(held ?? reachedBy(file, target))) {
        const known = owned.get(to) ?? new Set<string>();
        const { size } = known;
        for (const one of given) known.add(one);
        owned.set(to, known);
        if (known.size > size) changed = true;
      }
    }
  }
  const passing = new Set<string>();
  // The tags that pass state or a handler.
  const reaching = new Set<string>();
  // It runs in a use that passes nothing, for its own sake or for a context other than this one.
  const isOwn = (key: string, file: string, but?: string): boolean => {
    const use = modules.get(file)?.lives.get(key.slice(file.length + 1));
    if (use === undefined || use.live) return use !== undefined;
    const isOther = (target: Target, fields: readonly string[] = []): boolean => followedField(file, target, fields, key) !== undefined && contextKey(file, target) !== but;
    return use.contexts.some(({ name, fields }) => isOther({ local: name }, fields)) || use.uses.some(({ specifier, name, fields }) => isLiveShared(find(specifier, name, file)) || isOther({ specifier, name }, fields));
  };
  const isMoved = (key: string, file: string, needs: readonly string[], origins: readonly Origin[]): boolean => origins.some((origin) => origin.kind !== "prop" && follows(key, file, needs, [origin]));
  const contextsMoving = (key: string, file: string, needs: readonly string[], origins: readonly Origin[]): ReadonlySet<string> | undefined => {
    const found = new Set<string>();
    for (const origin of origins) {
      if (!isMoved(key, file, needs, [origin])) continue;
      const context = origin.kind === "context" || origin.kind === "import" ? contextKey(file, origin.kind === "context" ? { local: origin.name } : origin) : undefined;
      if (context === undefined || !searched.has(context)) return undefined;
      found.add(context);
    }
    return found;
  };
  const movedUnder = (key: string, file: string, needs: readonly string[], origins: readonly Origin[]): ReadonlySet<string> | undefined => {
    const found = contextsMoving(key, file, needs, origins);
    if (found === undefined || found.size === 0) return found;
    const use = modules.get(file)?.lives.get(key.slice(file.length + 1));
    if (use?.live === true || use?.uses.some(({ specifier, name }) => isLiveShared(find(specifier, name, file))) === true) return undefined;
    const read = [...(readsOf.get(key) ?? [])];
    return read.every((context) => searched.has(context) || contexts.get(context.slice("context\n".length))?.followed !== true) ? new Set([...found, ...read]) : undefined;
  };
  const moving = new Set<string>();
  const givesOn = new Set<string>();
  const isUnder = (one: string, tag: string): boolean => calledUnder.has(one) && (reaching.has(tag) || [...(calledUnder.get(one) ?? [])].some((context) => moving.has(`${context}\n${tag}`)));
  const givers = new Set<string>();
  const inRows = new Map<string, Set<number>>();
  const unused = unusedIn(modules, find);
  const isFunction = ({ specifier, name }: { specifier: string; name: string }, file: string): boolean => isFunctionAt((head) => find(specifier, head, file), name);
  const givesFunction = (key: string, file: string, needs: readonly string[], { written, props, functions }: Called): string | undefined =>
    written || functions.some((one) => isFunction(one, file)) ? "" : causeOf(key, file, needs, props, true);
  const gets = new Map<string, Set<string>>();
  const got = (key: string, opening: number, name: string): void => {
    gets.set(key, (gets.get(key) ?? new Set<string>()).add(`${opening} ${name}`));
  };
  // The first push gives a child every live prop, and each of them counts as changed then.
  const isGotAt = (to: string, name: string, tag: string): boolean => {
    const level = levels.get(`${to}\n${name}`);
    return level !== undefined && (level === calledIf.always || (level === calledIf.any ? reaching : passing).has(tag) || isUnder(`${to}\n${name}`, tag));
  };
  const isReachedBy = (key: string, needs: readonly string[]): boolean => [...(live.get(key)?.values() ?? [])].some((follow) => isReached(follow, needs));
  // A provider that passes nothing on leaves its readers as they are, unless their own script asks.
  const isGivenBy = (key: string, file: string, provider: Provides, context: { file: string; name: string }, name: string): boolean =>
    isAlways(`context\n${keyOf(context.file, context.name)}`, name) || isOwn(key, file) || isReachedBy(key, provider.needs) || provider.fields.some((one) => follows(key, file, provider.needs, one.from));
  // What a use of this component has to pass for the child that stands there to call a function.
  const levelIn = (key: string, file: string, to: string, name: string, at: number): readonly [level: number, within: Iterable<string>] => {
    const level = levels.get(`${to}\n${name}`) ?? calledIf.state;
    const beside = (edges.get(key) ?? []).filter(({ opening, to: other }) => opening === at && other === to);
    const moved = beside.map(({ needs, value }) => movedUnder(key, file, needs, value));
    const asking = [...(calledUnder.get(`${to}\n${name}`) ?? [])];
    moved.push(...asking.map((context) => movedInside(context, key, at)));
    const isRun = moved.includes(undefined) || (level === calledIf.any && beside.some(({ handler, functions = [] }) => handler === true || functions.some((one) => isFunction(one, file))));
    return [isRun ? calledIf.always : level, [...asking, ...moved.flatMap((one) => [...(one ?? [])])]];
  };
  // The props, and the fields of a context, that a handler or an effect calls, which has the newest function only from the root it is left on.
  const scripted = new NamedValues<string>();
  const keeps = new NamedValues<string>();
  const script = (into: Map<string, string>, key: string, file: string, origins: readonly Origin[], by: string, mark: (owner: string) => void = () => undefined): void => {
    const add = (owner: string, name: string): void => {
      if (into.has(`${owner}\n${name}`)) return;
      into.set(`${owner}\n${name}`, by);
      mark(owner);
    };
    for (const origin of origins) {
      if (origin.kind === "prop") add(key, origin.name);
      if (origin.kind !== "context" && origin.kind !== "import") continue;
      const context = contextKey(file, origin.kind === "context" ? { local: origin.name } : origin);
      if (context !== undefined) for (const field of origin.fields ?? []) add(context, field);
    }
  };
  for (const [file, { asks }] of modules) for (const [name, found] of asks) for (const { always, beside, from } of found) if (always || beside || from.some(({ kind }) => kind === "state")) script(scripted, keyOf(file, name), file, from, name);
  for (const [file, module] of modules) for (const [name, from] of module.keeps) script(keeps, keyOf(file, name), file, from, name);
  const uses = [...edges].flatMap(([key, found]) => found.map((edge) => ({ key, edge })));
  const usesByTarget = readersOf(uses, ({ edge }) => [edge.to]);
  const flows = [...provided, ...uses];
  const flowsByTarget = readersOf(flows, (flow) => ["edge" in flow ? flow.edge.to : `context\n${keyOf(flow.context.file, flow.context.name)}`]);
  for (const into of [scripted, keeps]) settle(flows, flowsByTarget, (flow, mark) => {
    if (!("edge" in flow)) {
      const { file, key, provider, context } = flow;
      for (const { name, from, called } of provider.fields) {
        const by = called === undefined ? undefined : into.get(`context\n${keyOf(context.file, context.name)}\n${name}`);
        if (by !== undefined) script(into, key, file, from, by, mark);
      }
      return;
    }
    const { key, edge: { file, to, prop, except, value, rename } } = flow;
    if (except === undefined) {
      const by = into.get(`${to}\n${prop}`);
      if (by !== undefined) script(into, key, file, value, by, mark);
      return;
    }
    for (const one of into.namesOf(to)) {
      const name = sourceName(one, rename);
      if (name !== undefined && !except.includes(name) && !isTooLong(name)) script(into, key, file, [{ kind: "prop", name }], into.get(`${to}\n${one}`) as string, mark);
    }
  });
  const handed = new Map<string, { to: string; prop: string; by: string }[]>();
  for (const [key, found] of edges) for (const { file, to, prop, except, called, value } of found) for (const origin of except === undefined && called !== undefined ? value : []) {
    const context = origin.kind === "context" || origin.kind === "import" ? contextKey(file, origin.kind === "context" ? { local: origin.name } : origin) : undefined;
    for (const field of context !== undefined && "fields" in origin ? (origin.fields ?? []) : []) handed.set(`${context}\n${field}`, [...(handed.get(`${context}\n${field}`) ?? []), { to, prop, by: key.slice(key.indexOf("\n") + 1) }]);
  }
  // A live context has a script that calls what it holds, also where nothing else in the component changes.
  const ofLive = new Set(provided.filter(({ context, provider }) => !context.built || provider.live).map(({ key }) => key));
  // The props of functions that their component holds on its root, with the component whose script calls each, and those along the way to it: no push can bring them.
  const onRoot = new NamedValues(scripted);
  const hold = (owner: string, name: string, by: string, mark: (owner: string) => void = () => undefined): void => {
    if (onRoot.has(`${owner}\n${name}`)) return;
    onRoot.set(`${owner}\n${name}`, by);
    mark(owner);
  };
  const readers = new Map<string, string>();
  for (const [file, { asks }] of modules) {
    for (const [name, found] of asks) {
      for (const origin of found.flatMap(({ from }) => from)) {
        const context = origin.kind === "context" || origin.kind === "import" ? contextKey(file, origin.kind === "context" ? { local: origin.name } : origin) : undefined;
        for (const field of "fields" in origin ? (origin.fields ?? []) : []) if (context !== undefined && !readers.has(`${context}\n${field}`)) readers.set(`${context}\n${field}`, name);
      }
    }
  }
  for (const [field, [first]] of handed) if (first !== undefined && !readers.has(field)) readers.set(field, first.by);
  for (const { key, provider, context } of provided) {
    for (const { name, called, from } of provider.fields) {
      const by = ofLive.has(key) ? key.slice(key.indexOf("\n") + 1) : readers.get(`context\n${keyOf(context.file, context.name)}\n${name}`);
      if (called === undefined || by === undefined) continue;
      for (const origin of from) if (origin.kind === "prop") hold(key, origin.name, by);
    }
  }
  settle(uses, usesByTarget, ({ key, edge: { to, prop, except, value, rename } }, mark) => {
    if (except === undefined) {
      const by = onRoot.get(`${to}\n${prop}`);
      if (by !== undefined) for (const origin of value) if (origin.kind === "prop") hold(key, origin.name, by, mark);
      return;
    }
    for (const one of onRoot.namesOf(to)) {
      const name = sourceName(one, rename);
      if (name !== undefined && !except.includes(name) && !isTooLong(name)) hold(key, name, onRoot.get(`${to}\n${one}`) as string, mark);
    }
  });
  // The functions that some use makes of what follows. A push brings them, as it does any other value.
  const made = new Set<string>();
  const make = (key: string, prop: string): boolean => {
    if (made.has(`${key}\n${prop}`) || onRoot.has(`${key}\n${prop}`)) return false;
    made.add(`${key}\n${prop}`);
    if (live.get(key)?.get(prop)?.handler === true) live.get(key)?.delete(prop);
    // What a component hands on comes to it in the same way.
    for (const [from, found] of edges) {
      for (const { to, prop: name, except, called, rename } of found) {
        if (to !== key) continue;
        if (except === undefined) for (const origin of name === prop ? (called?.props ?? []) : []) if (origin.kind === "prop") make(from, origin.name);
        const own = except === undefined ? undefined : sourceName(prop, rename);
        if (own !== undefined && except?.includes(own) !== true && !isTooLong(own) && isTaken(from, own)) make(from, own);
      }
    }
    return true;
  };
  const withGivers = (props: Iterable<string>): Set<string> => {
    const found = new NamedValues([...props].map((prop) => [prop, true] as const));
    settle(uses, usesByTarget, ({ key, edge: { to, prop, except, called, rename } }, mark) => {
      const add = (name: string): void => {
        if (found.has(`${key}\n${name}`)) return;
        found.set(`${key}\n${name}`, true);
        mark(key);
      };
      if (except === undefined) for (const origin of found.has(`${to}\n${prop}`) ? (called?.props ?? []) : []) if (origin.kind === "prop") add(origin.name);
      if (except !== undefined) for (const one of found.namesOf(to)) {
        const name = sourceName(one, rename);
        if (name !== undefined && !except.includes(name) && !isTooLong(name)) add(name);
      }
    });
    return new Set(found.keys());
  };
  const callers = withGivers(new Set([...modules].flatMap(([file, { calls }]) => [...calls].flatMap(([name, props]) => [...props].map((prop) => `${keyOf(file, name)}\n${prop}`)))));
  // What only tests a function needs it in a new row too.
  const testers = withGivers(new Set([...modules].flatMap(([file, { asks }]) => [...asks].flatMap(([name, found]) => found.filter(({ handed }) => !handed).flatMap(({ from }) => from.flatMap((origin) => (origin.kind === "prop" ? [`${keyOf(file, name)}\n${origin.name}`] : [])))))));
  const functionProps = new NamedValues<true>();
  const holdsFunction = (key: string, file: string, { written, functions, props }: Called): boolean =>
    written || functions.some((one) => isFunction(one, file)) || props.some((origin) => {
      if (origin.kind === "prop") return functionProps.has(`${key}\n${origin.name}`);
      const context = origin.kind === "context" || origin.kind === "import" ? contextKey(file, origin.kind === "context" ? { local: origin.name } : origin) : undefined;
      return context !== undefined && "fields" in origin && (origin.fields ?? []).some((field) => functionProps.has(`${context}\n${field}`));
    });
  for (let size = -1; size !== functionProps.size; ) {
    size = functionProps.size;
    for (const { file, key, provider, context } of provided) {
      for (const { name, called } of provider.fields) if (called !== undefined && holdsFunction(key, file, called)) functionProps.set(`context\n${keyOf(context.file, context.name)}\n${name}`, true);
    }
    for (const { key, edge: { file, to, prop, except, called, rename } } of uses) {
      if (called !== undefined && holdsFunction(key, file, called)) functionProps.set(`${to}\n${prop}`, true);
      if (except !== undefined) for (const given of functionProps.namesOf(key)) {
        const name = except.includes(given) ? undefined : renamed(given, rename);
        if (name !== undefined && !isTooLong(name)) functionProps.set(`${to}\n${name}`, true);
      }
    }
  }
  const isReadInRow = (one: string): boolean => callers.has(one) || (testers.has(one) && functionProps.has(one));
  const readsOf = new Map<string, Set<string>>();
  const asksUnder = new Set<string>();
  for (const [file, { lives }] of modules) for (const [name, { contexts: own, uses: imported }] of lives) {
    const read = [...own.map((one) => contextKey(file, { local: one.name })), ...imported.map(({ specifier, name: from }) => contextKey(file, { specifier, name: from }))].filter((one) => one !== undefined);
    const key = keyOf(file, name);
    if (read.length === 0) continue;
    readsOf.set(key, new Set(read));
    for (const one of read) asksUnder.add(one);
  }
  const providersOf = new Map<string, typeof provided>();
  if (asksUnder.size > 0) for (const one of provided) {
    const context = contextKey(one.file, one.provider.context);
    if (context !== undefined) providersOf.set(context, [...(providersOf.get(context) ?? []), one]);
  }
  const placings = asksUnder.size === 0 ? [] : [...modules].flatMap(([file, module]) => [...module.uses].flatMap(([name, found]) => found.map((use) => ({ file, name, key: keyOf(file, name), use, to: use.target === undefined ? [] : targetsAt(file, name, use.target) }))));
  const placedBy = readersOf(placings, ({ to }) => to);
  const upwards = (from: Iterable<string>): Set<string> => {
    const all = new Set(from);
    for (const one of all) for (const at of placedBy.get(one) ?? []) all.add(placings[at]?.key ?? one);
    return all;
  };
  const anywhere = new Set([...values, ...[...modules].flatMap(([file, { loose }]) => loose.flatMap((target) => (target === undefined ? [] : idsOf(reachedBy(file, target)))))]);
  const leading = upwards(readsOf.keys());
  const components = placings.length === 0 ? [] : [...modules].flatMap(([file, { takes }]) => [...takes.keys()].map((name) => keyOf(file, name))).filter((key) => leading.has(key));
  const spotsOf = (file: string, name: string, within: Use["within"]): Spot[] => within.map(({ target, prop, at }) => ({ at, into: target === undefined ? undefined : targetsAt(file, name, target).map((one) => `${one}\n${prop}`) }));
  const ways = placings.flatMap(({ file, name, key, use, to }) => {
    const ends = to.filter((one) => leading.has(one));
    return ends.length === 0 ? [] : [{ file, key, use, to: ends, around: use.within.map(({ target, prop, at }) => ({ at, prop, by: target === undefined ? undefined : targetsAt(file, name, target) })), spots: spotsOf(file, name, use.within) }];
  });
  const waysTo = readersOf(ways, ({ to }) => to);
  const standing = placings.length === 0 ? [] : [...modules].flatMap(([file, { stands }]) => [...stands].flatMap(([name, props]) => [...props].map(([prop, places]) => ({
    key: keyOf(file, name),
    prop,
    places: places.map(({ within, paths }) => ({ paths, around: spotsOf(file, name, within) })),
  }))));
  const standingIn = readersOf(standing, ({ key, places }) => [...new Set([key, ...places.flatMap(({ around }) => around.flatMap(({ into }) => into ?? []))])]);
  const unplaced = standing.flatMap(({ places }, index) => (places.every(({ paths }) => paths.length === 0) ? [index] : []));
  const coveringIn = (around: readonly Spot[], covered: ReadonlySet<string>): ReadonlySet<number> => {
    if (covered.size === 0 || !around.some(({ into }) => into?.some((one) => covered.has(one)) === true)) return nowhere;
    const isCovered = ({ into }: Spot): boolean => into !== undefined && into.length > 0 && into.every((one) => covered.has(one));
    const open = new Set(around.filter((one) => !isCovered(one)).map(({ at }) => at));
    return new Set(around.map(({ at }) => at).filter((at) => !open.has(at)));
  };
  const coveredBy = (providers: typeof provided): ReadonlySet<string> => {
    const covered = new Set<string>();
    const openings = new Map<string, number[]>();
    for (const { key, provider } of providers) openings.set(key, [...(openings.get(key) ?? []), provider.opening]);
    const again = [...openings.keys(), ""];
    for (const from of again) {
      for (const index of (from === "" ? unplaced : standingIn.get(from)) ?? []) {
        const { key, prop, places } = standing[index] as (typeof standing)[number];
        if (covered.has(`${key}\n${prop}`)) continue;
        const own = new Set(openings.get(key));
        const isCovered = ({ paths, around }: (typeof places)[number]): boolean => {
          const covering = coveringIn(around, covered);
          return paths.every((path) => path.some((at) => own.has(at) || covering.has(at)));
        };
        if (!places.every(isCovered)) continue;
        covered.add(`${key}\n${prop}`);
        again.push(`${key}\n${prop}`);
      }
    }
    return covered;
  };
  const nearestOf = ({ paths }: Use, own: typeof provided, covering: ReadonlySet<number>): { providers: typeof provided; open: boolean; reached: ReadonlySet<number> } => {
    if (own.length === 0 && covering.size === 0) return { providers: [], open: paths.length > 0, reached: new Set(paths.flat()) };
    const starts = new Map(own.map((one) => [one.provider.opening, one]));
    const ends = paths.map((path) => path.findIndex((at) => starts.has(at) || covering.has(at)));
    const providers = new Set(paths.flatMap((path, index) => starts.get(path[ends[index] ?? -1] ?? untraced) ?? []));
    return { providers: [...providers], open: ends.includes(-1), reached: new Set(paths.flatMap((path, index) => (ends[index] === -1 ? path : path.slice(0, (ends[index] as number) + (covering.has(path[ends[index] as number] as number) ? 1 : 0))))) };
  };
  const stepsAt = new Map<string, Pick<(typeof ways)[number], "file" | "use" | "around"> & { providers: typeof provided }>();
  const providingLive = new Map<string, ReadonlySet<string>>();
  const movedInside = (context: string, key: string, at: number): ReadonlySet<string> | undefined => {
    const step = stepsAt.get(`${context}\n${key}\n${at}`);
    if (step === undefined) return noContexts;
    const { file, use, around, providers } = step;
    if (around.some(({ by }) => by === undefined || by.some((one) => providingLive.get(context)?.has(one) === true))) return undefined;
    if (providers.some((one) => givesOn.has(`${context}\n${one.key}\n${one.provider.opening}`))) return undefined;
    const beside = (edges.get(key) ?? []).filter(({ opening }) => around.some((one) => one.at === opening));
    const moved = [
      contextsMoving(key, file, [], use.row),
      ...beside.map(({ needs, value }) => contextsMoving(key, file, needs, value)),
      ...providers.flatMap(({ provider: { fields, needs } }) => fields.map(({ from, first }) => contextsMoving(key, file, needs, [...from, ...(late.has(key) ? first : [])]))),
    ];
    return moved.includes(undefined) ? undefined : new Set(moved.flatMap((one) => [...(one ?? [])]));
  };
  const searches = [...asksUnder].flatMap((context) => {
    const providers = providersOf.get(context) ?? [];
    if (providers.length === 0) return [];
    const providing = upwards(providers.map(({ key }) => key));
    const isAround = [...providing].some((key) => basename(key.split("\n")[0] ?? "").startsWith("_layout."));
    const covered = coveredBy(providers.filter(({ key }) => readsOf.get(key)?.has(context) !== true));
    const leads = upwards([...readsOf].flatMap(([key, read]) => (read.has(context) ? [key] : [])));
    const own = new Map<string, typeof provided>();
    for (const one of providers) own.set(one.key, [...(own.get(one.key) ?? []), one]);
    const placed = [...new Set([...leads].flatMap((key) => waysTo.get(key) ?? []))].sort((a, b) => a - b);
    const steps = placed.map((index) => {
      const way = ways[index] as (typeof ways)[number];
      const nearest = nearestOf(way.use, own.get(way.key) ?? [], coveringIn(way.spots, covered));
      return { ...way, tag: `${context}\n${way.key}\n${way.use.opening}`, placed: { isLive: false, parts: new Set<Tags>() }, to: way.to.filter((one) => leads.has(one)), ...nearest, around: way.around.filter(({ at, by }) => (nearest.reached.has(at) || nearest.reached.has(untraced)) && (by === undefined || by.some((one) => providing.has(one)))).map((one) => ({ ...one, tag: `${way.key}\n${one.at}` })) };
    });
    searched.add(context);
    for (const step of steps) stepsAt.set(`${context}\n${step.key}\n${step.use.opening}`, step);
    return [{ context, providing, steps, free: components.filter((key) => leads.has(key) && (anywhere.has(key) || (isAround && !placedBy.has(key)))) }];
  });
  const noParts: Tags = new Map();
  const placeUnder = ({ context, providing, steps, free }: (typeof searches)[number]): boolean => {
    const known = under.get(context) ?? new Map<string, Tags>();
    under.set(context, known);
    let isNew = false;
    const put = (key: string, found: Tags): void => {
      const own = madeBy(key);
      const given = new Map([...found].filter(([prop]) => own.includes(prop)));
      const before = known.get(key);
      const all = before === undefined ? given : (joinTags([before, given]) ?? given);
      if (before !== undefined && sizeOf(before) === sizeOf(all)) return;
      known.set(key, all);
      isNew = true;
    };
    for (const key of free) put(key, new Map());
    const always = upwards([...providing].filter((key) => isOwn(key, key.split("\n")[0] ?? "", context)));
    const isGivingOn = ({ key, provider }: (typeof provided)[number]): boolean => givesOn.size > 0 && givesOn.has(`${context}\n${key}\n${provider.opening}`);
    for (const key of upwards((providersOf.get(context) ?? []).filter(isGivingOn).map(({ key }) => key))) always.add(key);
    providingLive.set(context, always);
    const broughtBy = (key: string, file: string, needs: readonly string[], origin: Origin): Tags | undefined => {
      if (causeOf(key, file, needs, [origin]) === undefined) return undefined;
      const from = origin.kind === "context" || origin.kind === "import" ? contextKey(file, origin.kind === "context" ? { local: origin.name } : origin) : undefined;
      if (from !== undefined) return under.get(from)?.get(key);
      return (origin.kind === "prop" ? live.get(key)?.get(origin.name)?.tags : undefined) ?? noParts;
    };
    for (const { file, key, use, to, around, providers, open, tag, placed } of steps) {
      if (placed.isLive && providers.length === 0 && !open) continue;
      const isLive = placed.isLive || around.some(({ tag: outer, by }) => by === undefined || passing.has(outer) || by.some((one) => always.has(one)) || follows(key, file, [], use.row));
      const own = open ? known.get(key) : undefined;
      if (!isLive && providers.length === 0 && own === undefined) continue;
      const brought = providers.flatMap((one) => (isGivingOn(one) ? [noParts] : [])).concat(providers.flatMap(({ provider: { fields, needs } }) => fields.flatMap(({ from, first }) => [...from, ...(late.has(key) ? first : [])].flatMap((origin) => broughtBy(key, file, needs, origin) ?? []))));
      if ((isLive || brought.length > 0 || own !== undefined) && !moving.has(tag)) {
        moving.add(tag);
        isNew = true;
      }
      const more = [...brought, ...(own === undefined ? [] : [own])].filter((from) => !placed.parts.has(from));
      for (const from of [...(isLive && !placed.isLive ? [undefined] : []), ...more]) for (const one of to) put(one, tagsAt(key, file, use.opening, one, from) ?? noParts);
      placed.isLive = isLive;
      for (const from of more) placed.parts.add(from);
    }
    return isNew;
  };
  // Parents come before children, so one pass settles all but components that render each other.
  for (let changed = true; changed; ) {
    changed = false;
    for (const [file, { asks }] of modules) {
      for (const [name, found] of asks) {
        const key = keyOf(file, name);
        if (unused.has(key)) continue;
        for (const { always: isAlways, provides, from } of found) {
          if (!isAlways && !(provides && ofLive.has(key)) && !follows(key, file, [], from)) continue;
          const read = new Set(from.map((origin) => (origin.kind === "context" || origin.kind === "import" ? contextKey(file, origin.kind === "context" ? { local: origin.name } : origin) : undefined)).filter((one) => one !== undefined));
          const isMixed = isAlways || read.size > 1 || isOwn(key, file, [...read][0]);
          const byProp = from.some((origin) => origin.kind === "prop" && follows(key, file, [], [origin]));
          const moved = movedUnder(key, file, [], from);
          if (read.size > 0) for (const origin of from) {
            if (origin.kind !== "prop") continue;
            const props = calledWith.get(key) ?? new Map<string, Set<string>>();
            calledWith.set(key, props.set(origin.name, new Set([...(props.get(origin.name) ?? []), ...read])));
          }
          if (askFor(key, file, from, isAlways || (provides && (isOwn(key, file) || ofLive.has(key))) || moved === undefined ? calledIf.always : calledIf.state, isMixed || byProp ? calledIf.always : calledIf.any, moved)) changed = true;
        }
      }
    }
    for (const { file, key, provider, context } of provided) {
      if (!context.built || provider.live) continue;
      for (const { name, from, first, called } of provider.fields) {
        const field = called !== undefined && browserCalls.get(`context\n${keyOf(context.file, context.name)}`)?.has(name) === true ? called : undefined;
        const isStrong = field !== undefined && (isAlways(`context\n${keyOf(context.file, context.name)}`, name) || isOwn(key, file));
        const isRun = isStrong || provider.fields.some((one) => isMoved(key, file, provider.needs, one.from));
        if (field !== undefined && askFor(key, file, from, isRun ? calledIf.always : calledIf.any)) changed = true;
        if (called?.written === true && wanted.get(keyOf(context.file, context.name))?.has("*") === true) givers.add(key);
        const giver = field !== undefined && isGivenBy(key, file, provider, context, name) ? givesFunction(key, file, provider.needs, field) : undefined;
        const readers = askers.get(`context\n${keyOf(context.file, context.name)}\n${name}`);
        // A reader hands it on as it does one that follows state.
        const isHanded = handed.get(`context\n${keyOf(context.file, context.name)}\n${name}`)?.some(({ to, prop }) => browserCalls.get(to)?.has(prop) === true) === true;
        if (giver !== undefined && readers !== undefined && (isHanded || !follows(key, file, provider.needs, from))) {
          const moves = movesOf(context, provider.place);
          if (giver === "" && isStrong) givers.add(key);
          const handing = `${contextKey(file, provider.context)}\n${key}\n${provider.opening}`;
          if (isHanded && !givesOn.has(handing)) {
            givesOn.add(handing);
            changed = true;
          }
          if (isHanded && !moves.fields.has(name)) {
            moves.fields.set(name, giver === "" ? provider.place : chained(provider.place, giver, true));
            Object.assign(moves, moves.followed ? {} : { followed: true, place: provider.place });
            changed = true;
          }
          if (!moves.functions.has(name)) {
            const place = giver === "" ? provider.place : chained(provider.place, giver, true);
            moves.functions.set(name, { place, readers });
            if (!moves.followed) Object.assign(moves, { followed: true, place });
            changed = true;
          }
          continue;
        }
        if (called?.written === true && !isWanted(context, name, provider.whole)) {
          movesOf(context, provider.place).unread.add(name);
          continue;
        }
        const state = causeOf(key, file, provider.needs, from) ?? (late.has(key) ? causeOf(key, file, provider.needs, first) : undefined);
        const cause = state ?? causeOf(key, file, provider.needs, from.filter((origin) => origin.kind === "prop" && isHandlerName(origin.name)), true);
        if (cause === undefined || followedField(file, provider.context, [name]) !== undefined) continue;
        if (!isWanted(context, name, provider.whole)) {
          movesOf(context, provider.place).unread.add(name);
          continue;
        }
        const moves = movesOf(context, provider.place);
        const place = chained(provider.place, cause, state === undefined);
        if (!moves.followed) Object.assign(moves, { followed: true, place });
        moves.fields.set(name, place);
        changed = true;
      }
    }
    for (const search of searches) if (contexts.get(search.context.slice("context\n".length))?.followed === true && placeUnder(search)) changed = true;
    for (const key of order) {
      for (const edge of edges.get(key) ?? []) {
        const { file, to, prop, place, value, row, whole, inner, handler, functions = [], except, given, spreads, handed: passedOn, needs, opening, hidden, settledBy, called, named, rename, tag: held } = edge;
        const isRow = follows(key, file, needs, row);
        // A new row is written in the browser, which calls there what the build called for the others.
        if (isRow && called !== undefined && isReadInRow(`${to}\n${prop}`) && askFor(key, file, value, calledIf.always)) changed = true;
        if (isRow && !isWhole(modules, find, { whole, inner }, to)) {
          if (called !== undefined) inRows.set(key, (inRows.get(key) ?? new Set<number>()).add(opening));
          continue;
        }
        const unreached = held === undefined || except !== undefined || follows(key, file, needs, value) ? undefined : value.flatMap((origin) => (origin.kind === "prop" ? (live.get(key)?.get(origin.name) ?? []) : [])).find(followsState);
        if (unreached !== undefined) {
          chosen.add(`${key}\n${held}`);
          if (to !== "" && !calledIn(key, held ?? "") && add(to, prop, { place: chained(place, unreached.place, false), handler: false, given: new Set(), settled: false, echo: true })) changed = true;
        }
        const tag = `${key}\n${opening}`;
        const isEarly = !hidden && !follows(key, file, needs, row);
        const send = (name: string, isHandler: boolean, uses: readonly string[], settled: boolean, cause: string | undefined, from: Tags | undefined, moves = false, still = false): void => {
          if (!isWith(key, edge, from)) {
            if (!isHandler && held !== undefined && calledIn(key, held) && add(to, name, { place: chained(place, cause, false), handler: false, given: new Set(), settled: false, echo: true })) changed = true;
            return;
          }
          if (held !== undefined) chosen.add(`${key}\n${held}`);
          if (to !== "" && add(to, name, { place: chained(place, cause, isHandler), handler: isHandler, given: new Set(uses), settled: settled && isEarly, tags: tagsAt(key, file, opening, to, from), doubts: new Map([...(live.get(key)?.get(sourceName(name, rename) ?? name)?.doubts ?? []), ...doubts]), ...(moves && { moves }), ...(still && { echo: true }) })) changed = true;
          if (!reaching.has(tag)) {
            reaching.add(tag);
            changed = true;
          }
          if ((isHandler && !moves) || passing.has(tag)) return;
          passing.add(tag);
          changed = true;
        };
        const doubts = spreads.flatMap((spread) => mayHold(key, spread).map((one) => [one, spread.place] as const));
        if (to !== "" && called?.writes === false && (callers.has(`${to}\n${prop}`) || givesFunction(key, file, needs, called) !== undefined) && !onRoot.has(`${to}\n${prop}`) && follows(key, file, needs, value) && make(to, prop)) changed = true;
        if (except === undefined && called !== undefined && !made.has(`${to}\n${prop}`) && to !== "" && isTaken(to, prop)) {
          const source = givesFunction(key, file, needs, called);
          // What a script of the child calls stays on its root, and a push says only that it may answer otherwise.
          const moves = source === undefined || called.writes ? undefined : causeOf(key, file, needs, value);
          if (moves !== undefined && ask(to, prop, scripted.has(`${to}\n${prop}`) ? calledIf.always : calledIf.state)) changed = true;
          const isAsked = browserCalls.get(to)?.has(prop) === true;
          const [level, within] = isAsked ? levelIn(key, file, to, prop, opening) : [calledIf.state, []];
          if (isAsked && askFor(key, file, value, level, calledIf.always, within)) changed = true;
          const giver = isAsked && (moves !== undefined || isGotAt(to, prop, tag)) ? source : undefined;
          if (giver !== undefined) {
            if (giver === "") givers.add(key);
            send(prop, true, [givenWith([...given.filter((one) => isGiven(key, one, passedOn)), ...spreads.flatMap((spread) => mayHold(key, spread))])], false, giver === "" ? undefined : giver, undefined, moves !== undefined);
            continue;
          }
        }
        // What a use of this component does not give, it does not hand on.
        const usesOf = (origins: readonly Origin[], isHandler: boolean, names: readonly string[], on: Pass["handed"]): string[] => {
          const followed = origins.flatMap((origin) => (origin.kind === "prop" ? (live.get(key)?.get(origin.name) ?? []) : []));
          if (on.length === 0 || followed.length === 0 || causeOf(key, file, needs, origins.filter(({ kind }) => kind !== "prop"), isHandler) !== undefined) return [givenWith(names)];
          return followed.flatMap(({ given: uses }) => [...uses]).map((use) => (use === "*" ? use : givenWith(names.filter((name) => on.every((one) => one.name !== name || use.split(" ").includes(one.from))))));
        };
        if (except === undefined) {
          if (named === true && !made.has(`${to}\n${prop}`)) continue;
          const isHandler = !made.has(`${to}\n${prop}`) && (functions.some((one) => isFunction(one, file)) || (handler ?? follows(key, file, needs, value, true)));
          const cause = causeOf(key, file, needs, value, isHandler);
          if (isHandler || cause !== undefined) send(prop, isHandler, usesOf(value, isHandler, [...given.filter((one) => isGiven(key, one, passedOn)), ...spreads.flatMap((spread) => mayHold(key, spread))], passedOn), settledBy?.every((name) => live.get(key)?.get(name)?.settled === true) === true, cause, tagsBy(key, file, needs, value, isHandler), false, !isHandler && isStill(key, file, needs, value));
          continue;
        }
        for (const asked of browserCalls.get(to) ?? []) {
          const name = sourceName(asked, rename);
          if (name !== undefined && (!isOwnName(name) || owned.get(key)?.has(name) === true) && !except.includes(name) && isTaken(key, name) && ask(key, name, ...levelIn(key, file, to, asked, opening))) changed = true;
        }
        for (const [name, follow] of [...(live.get(key) ?? [])]) {
          const handed = renamed(name, rename);
          if (handed === undefined || except.includes(name) || !isReached(follow, needs)) continue;
          // It never changes, so it makes nothing live in a part that does not follow it.
          if (follow.echo === true || sizeOf(follow.tags) !== sizeOf(follow.allTags)) {
            const at = tagsAt(key, file, opening, to, follow.allTags);
            if (live.get(to)?.has(handed) === true && isWith(key, edge, follow.allTags) && add(to, handed, { ...follow, given: new Set(), settled: false, echo: true, tags: at, allTags: at })) changed = true;
            if (follow.echo === true) continue;
          }
          if (made.has(`${key}\n${name}`) && make(to, handed)) changed = true;
          const others = spreads.filter(({ own }) => !own).flatMap((spread) => mayHold(key, spread));
          const mine = spreads.filter(({ own }) => own);
          send(handed, follow.handler, [...follow.given].map((use) => (use === "*" ? use : givenWith([...given.filter((one) => passedOn.every((prop) => prop.name !== one || use.split(" ").includes(prop.from))), ...others, ...mine.flatMap((spread) => handedBy(spread, use.split(" ")))]))), follow.settled, follow.place, follow.tags, follow.moves);
        }
        // What a given element has of its own under a name that follows state has to be there to win over it.
        if (rename?.from !== undefined) {
          const besides = (edges.get(key) ?? []).filter((edge) => edge.opening === opening);
          const isGiven = (name: string): boolean => owned.get(key)?.has(name) === true;
          for (const { prop: name, except: left } of besides) {
            const own = left === undefined && name !== "" ? sourceName(name, rename) : undefined;
            const cause = own !== undefined && isGiven(own) ? [...besides].find((edge) => edge.prop === name && edge.except === undefined) : undefined;
            if (own !== undefined && cause !== undefined && !isHandlerProp(name) && (follows(key, file, needs, cause.value) || live.get(to)?.has(name) === true) && add(key, own, { place: cause.place, handler: false, given: new Set(["*"]), settled: false, echo: true, tags: to === "" ? undefined : tagsBehind(key, edge, live.get(to)?.get(name)?.allTags) })) changed = true;
          }
          for (const [name, follow] of [...(live.get(key) ?? [])]) {
            const own = !isOwnName(name) && followsState(follow) && besides.some((edge) => edge.rename?.plain === true && edge.except?.includes(name) !== true) ? sourceName(name, rename) : undefined;
            if (own !== undefined && isGiven(own) && add(key, own, { ...follow, given: new Set(["*"]), settled: false, echo: true, tags: follow.allTags })) changed = true;
            const other = followsState(follow) ? renamed(name, rename) : undefined;
            if (other !== undefined && besides.some((edge) => edge.rename?.plain === true && edge.except?.includes(other) !== true) && isGiven(other) && add(key, other, { ...follow, given: new Set(["*"]), settled: false, echo: true, tags: follow.allTags })) changed = true;
          }
        }
        // A push holds every live prop of the child, so what a spread may hold of them has to be live here too.
        if (!passing.has(tag)) continue;
        for (const [taken, follow] of [...(live.get(to) ?? [])]) {
          const name = sourceName(taken, rename);
          if (name !== undefined && (!isOwnName(name) || owned.get(key)?.has(name) === true) && followsState(follow) && !except.includes(name) && !given.includes(name) && !live.get(key)?.has(name) && add(key, name, { ...follow, given: new Set(["*"]), settled: false, echo: true, tags: tagsBehind(key, edge, follow.allTags), allTags: tagsBehind(key, edge, follow.allTags) })) changed = true;
        }
      }
    }
  }
  for (const [key, read] of readsOf) for (const context of read) {
    const moves = contexts.get(context.slice("context\n".length));
    if (isApart(context, key)) moves?.apart.add(key);
    else if (searched.has(context) && madeBy(key).length > 0) moves?.parts.set(key, tagsUnder(context, key));
  }
  for (const { provider, context } of provided) {
    for (const field of provider.fixed) {
      const { fixed } = movesOf(context, provider.place);
      if (!fixed.has(field)) fixed.set(field, provider.place);
    }
  }
  for (const [file, { lives }] of modules) {
    for (const { written } of lives.values()) {
      for (const { target, fields } of written) {
        const found = fields.length === 0 ? undefined : contextOf(file, target);
        const from = found && provided.find(({ context }) => context.file === found.file && context.name === found.name);
        if (from !== undefined) for (const field of fields) movesOf(from.context, from.provider.place).written.add(field);
      }
    }
  }
  const runs = new Map([...browserCalls].map(([key, names]) => [key, new Map([...names].flatMap((name): [string, string][] => {
    const isRun = scripted.has(`${key}\n${name}`) || keeps.has(`${key}\n${name}`) || calledUnder.has(`${key}\n${name}`) || (levels.get(`${key}\n${name}`) ?? 0) > calledIf.state;
    return isRun ? [[name, onRoot.get(`${key}\n${name}`) ?? key.slice(key.lastIndexOf("\n") + 1)]] : [];
  }))]));
  // A component that calls a prop takes it from its root, also where no use gives a function that the compiler can name.
  for (let size = -1; size !== callers.size; ) {
    size = callers.size;
    for (const [key, found] of edges) {
      for (const { to, prop, except, called } of found) {
        if (except === undefined) for (const origin of callers.has(`${to}\n${prop}`) ? (called?.props ?? []) : []) if (origin.kind === "prop") callers.add(`${key}\n${origin.name}`);
        if (except !== undefined) for (const name of browserCalls.get(to) ?? []) if (!except.includes(name) && callers.has(`${to}\n${name}`)) callers.add(`${key}\n${name}`);
      }
    }
  }
  const isGivenChild = new Set([...edges.values()].flat().flatMap(({ to, prop, called }) => (prop === "children" && called !== undefined ? [to] : [])));
  const nearIn = (key: string): Follow | undefined => [...(live.get(key)?.values() ?? [])].find(({ handler }) => !handler);
  for (const [key, names] of browserCalls) {
    const near = nearIn(key);
    for (const name of near === undefined ? [] : names) {
      if ((name !== "children" || isGivenChild.has(key)) && !made.has(`${key}\n${name}`) && callers.has(`${key}\n${name}`) && live.get(key)?.has(name) !== true) live.get(key)?.set(name, { place: near?.place ?? "", handler: true, given: new Set(["*"]), settled: false });
    }
  }
  for (const one of made) {
    const at = one.lastIndexOf("\n");
    const [key, prop] = [one.slice(0, at), one.slice(at + 1)];
    browserCalls.get(key)?.delete(prop);
    // A push brings it with the rest, also where the function itself follows nothing.
    const near = nearIn(key);
    if (near !== undefined && live.get(key)?.has(prop) !== true && (!isOwnName(prop) || owned.get(key)?.has(prop) === true)) live.get(key)?.set(prop, { place: near.place, handler: false, given: new Set(["*"]), settled: false, echo: true });
  }
  for (const [key, asked] of browserCalls) {
    const [kind, file, name] = key.split("\n");
    if (kind === "context" && file !== undefined && name !== undefined) movesOf({ file, name }, "").asked = asked;
  }
  for (const [key, found] of edges) for (const { to, opening } of found) for (const name of browserCalls.get(to) ?? []) if (isGotAt(to, name, `${key}\n${opening}`)) got(key, opening, name);
  for (const { file, key, provider, context } of provided) {
    for (const name of browserCalls.get(`context\n${keyOf(context.file, context.name)}`) ?? []) if (isGivenBy(key, file, provider, context, name)) got(key, provider.opening, name);
  }
  const isDoubted = (file: string, { target, prop }: ModulePasses["doubts"][number]): boolean =>
    !("held" in target) &&
    ("file" in target ? [target] : resolveNamed(modules, find, file, target).filter(isComponent)).some(({ file: from, name }) => {
      const read = browserCalls.get(keyOf(from, name));
      return prop === "*" ? read !== undefined : read?.has(prop) === true;
    });
  const doubted = new Set([...modules].flatMap(([file, { doubts }]) => (doubts.some((doubt) => isDoubted(file, doubt)) ? [file] : [])));
  const changed = new Set<string>();
  for (const { file, key, provider, context } of provided) {
    const moves = contexts.get(keyOf(context.file, context.name));
    for (const { name, from, first } of moves === undefined ? [] : provider.fields) {
      if (late.has(key) && first.length > 0) moves?.first.add(name);
      if (moves?.functions.has(name) === true || follows(key, file, provider.needs, from)) changed.add(`${keyOf(context.file, context.name)}\n${name}`);
    }
  }
  for (const [key, { first }] of contexts) for (const name of [...first]) if (changed.has(`${key}\n${name}`) || changed.has(`${key}\n*`)) first.delete(name);
  const moves = new Map<string, Map<string, ContextMoves>>();
  for (const { file, name, ...found } of contexts.values()) moves.set(file, (moves.get(file) ?? new Map<string, ContextMoves>()).set(name, found));
  // What `<Slot>` joins has to be a text, and so has all that comes to it or goes from it in a spread.
  const texts = new Set<string>();
  const text = (key: string, name: string | undefined): void => {
    const [file = "", component = ""] = key.split("\n");
    if (name !== undefined && isWorded(name) && modules.get(file)?.worded.get(component)?.has(name) !== true) texts.add(`${key}\n${name}`);
  };
  if (hasSlots) for (let size = -1; size !== texts.size; ) {
    size = texts.size;
    for (const [key, found] of edges) for (const { to, except, rename, opening } of found) for (const name of except === undefined ? [] : ["class", "style"]) {
      if (rename?.from !== undefined) text(to, name);
      if (except?.includes(name) === true || rename?.from !== undefined) continue;
      if (texts.has(`${to}\n${name}`) || found.some((other) => other.opening === opening && other.rename?.from !== undefined)) text(key, name);
      if (texts.has(`${key}\n${name}`)) text(to, name);
    }
  }
  const byFile = new Map<string, Map<string, ReadonlyMap<string, Follow>>>();
  for (const [key, props] of live) {
    const [file = "", name = ""] = key.split("\n");
    const components = byFile.get(file) ?? new Map<string, ReadonlyMap<string, Follow>>();
    byFile.set(file, components.set(name, new Map([...props].map(([prop, follow]) => [prop, isWorded(partsOf(prop)[0]) && (isOwnName(prop) || texts.has(`${key}\n${prop}`)) ? { ...follow, text: true as const } : follow] as const).sort(([one], [other]) => (one < other ? -1 : 1)))));
  }
  for (const [file, { held }] of modules) for (const [name, own] of held) {
    const key = keyOf(file, name);
    if ([...(live.get(key)?.values() ?? [])].some(followsState) || isOwn(key, file)) for (const tag of own.keys()) if (calledIn(key, tag)) chosen.add(`${key}\n${tag}`);
  }
  for (const [file, { roots }] of modules) for (const [name, { targets }] of roots) for (const target of targets) if ("held" in target) chosen.add(`${keyOf(file, name)}\n${target.held}`);
  const needed = new Map([...tags].map(([file, components]) => [file, new Map([...components].map(([name, held]) => [name, new Map([...held].filter(([tag]) => chosen.has(`${keyOf(file, name)}\n${tag}`) && !unknown.has(`${keyOf(file, name)}\n${tag}`)))]))]));
  // A component starts with the one that returns it, whatever it is given itself.
  const starts = new Set([...modules].flatMap(([file, { roots }]) => [...roots].flatMap(([name, { targets }]) => targets.flatMap((target) => ("held" in target ? (tags.get(file)?.get(name)?.get(target.held) ?? []) : reachedBy(file, target))).filter(isComponent).map((to) => `${keyOf(file, name)}\n${keyOf(to.file, to.name)}`))));
  const neverGiven: Reached["neverGiven"] = (hasOwn) => {
    const given = new Map<string, Set<string>>();
    for (const key of new Set([...may.keys(), ...live.keys()])) {
      const uses = [...(live.get(key)?.values() ?? [])].flatMap((follow) => [...follow.given]);
      given.set(key, hasOwn(key) || values.has(key) ? new Set(may.get(key)) : new Set(uses.includes("*") ? asked : uses.flatMap((use) => use.split(" ").filter((one) => one !== ""))));
    }
    hand(given, (key, to) => (hasOwn(key) || live.has(key)) && starts.has(`${key}\n${to}`));
    return (key, prop) => asked.has(prop) && given.get(key)?.has(prop) !== true;
  };
  const lost = new Map<string, Lost[]>();
  type Added = ReadonlyMap<string, Lost["kind"]>;
  const strongest = (one: Lost["kind"] | undefined, other: Lost["kind"]): Lost["kind"] => (one === undefined || one === "fixed" || one === "children" || (one === "state" && other === "handler") ? other : one);
  const own = new Set(["key", "ref", "use", "load", "*"]);
  const partsAt = new Map<string, { gives: Map<number, Gift[]>; slots: Map<number, SlotTag[]>; passes: Map<number, Pass[]> }>();
  const partsOfKey = (key: string, name: string, module: ModulePasses | undefined) => {
    const known = partsAt.get(key);
    if (known !== undefined) return known;
    const found = {
      gives: groupedBy(module?.gives.get(name) ?? [], ({ opening }) => opening),
      slots: groupedBy(module?.slotTags.get(name) ?? [], ({ at }) => at),
      passes: groupedBy(module?.components.get(name) ?? [], ({ opening }) => opening),
    };
    partsAt.set(key, found);
    return found;
  };
  interface Kept {
    added: Added;
    id: number;
    content: number;
    at: Map<string, Added>;
  }
  const same = new Map<string, Kept>();
  const contents = new Map<string, number>();
  const kept = new WeakMap<Added, Kept>();
  const keptOf = (added: Added): Kept => {
    const known = kept.get(added);
    if (known !== undefined) return known;
    const all = [...added];
    const written = JSON.stringify(all);
    const before = same.get(written);
    if (before !== undefined) {
      kept.set(added, before);
      return before;
    }
    const sorted = JSON.stringify(all.sort(([one], [other]) => (one < other ? -1 : 1)));
    const content = contents.get(sorted) ?? contents.size;
    contents.set(sorted, content);
    const found = { added, id: same.size, content, at: new Map<string, Added>() };
    same.set(written, found);
    kept.set(added, found);
    return found;
  };
  const nothingAdded: Added = new Map();
  // What one tag of a component gives in a use of that component that has `from`.
  const addedAt = (key: string, file: string, at: number, from: Added): Added => {
    const { at: known } = keptOf(from);
    const place = `${at}\n${key}`;
    const found = known.get(place) ?? keptOf(findAdded(key, file, at, from)).added;
    known.set(place, found);
    return found;
  };
  const findAdded = (key: string, file: string, at: number, from: Added): Added => {
    const found = new Map<string, Lost["kind"]>();
    const put = (name: string, kind: Lost["kind"]): void => {
      if (!isOwnName(name)) found.set(name, strongest(found.get(name), kind));
    };
    const name = key.slice(file.length + 1);
    const parts = partsOfKey(key, name, modules.get(file));
    for (const { names, spreads } of parts.gives.get(at) ?? []) {
      for (const one of names) put(one, "fixed");
      if (spreads.some((spread) => !spread.own)) put("*", "fixed");
    }
    for (const { inside } of parts.slots.get(at) ?? []) {
      if (inside.some((origin) => (origin.kind !== "prop" || origin.name !== "children") && follows(key, file, [], [origin]))) put("children", "state");
    }
    for (const { prop, except, rename, value, handler, functions = [], called } of parts.passes.get(at) ?? []) {
      if (rename?.from !== undefined) continue;
      if (except !== undefined) {
        for (const [one, kind] of from) {
          const to = except.includes(one) ? undefined : renamed(one, rename);
          if (to !== undefined) put(to, kind);
        }
        continue;
      }
      if (called !== undefined) continue;
      if (handler === true || functions.some((one) => isFunction(one, file))) put(prop, "handler");
      for (const origin of value) put(prop, origin.kind === "prop" ? (from.get(origin.name) ?? "fixed") : follows(key, file, [], [origin]) ? "state" : "fixed");
    }
    return found;
  };
  const lose = (file: string, at: number, given: string | undefined, by: string | undefined, added: Added, component: string): void => {
    for (const [prop, found] of added) {
      const [holder = "", name = ""] = component.split("\n");
      const reader = modules.get(holder);
      if (own.has(prop) || (reader?.reads.has(name) === true && reader.reads.get(name)?.includes(prop) !== false && !(prop === "children" && reader.childless.has(name)))) continue;
      const kind = prop === "children" && found === "fixed" ? "children" : found;
      const all = lost.get(file) ?? [];
      const known = all.find((one) => one.at === at && one.given === given && one.prop === prop && one.kind !== "slot");
      if (known === undefined) all.push({ at, given, prop, component: component.slice(component.indexOf("\n") + 1), by, kind });
      else known.kind = strongest(known.kind, kind);
      lost.set(file, all);
    }
  };
  // `findGiven` refuses the `<Slot>` for a handler of its own that an element of the site drops.
  const isRefusedAtSlot = (written: Added, component: string): boolean => {
    const at = component.indexOf("\n");
    return modules.get(component.slice(0, at))?.placed.includes(component.slice(at + 1)) !== true && [...written].some(([prop, kind]) => kind === "handler" && !isTaken(component, prop));
  };
  interface Arrival {
    by: string;
    more: Added;
    written: Added;
  }
  // Follows an element from the tag that gives it to each `<Slot>` that writes it, with what that use gives beside it.
  const follow = (key: string, prop: string, from: Added, seen: Set<string>, reached: Arrival[]): void => {
    const id = `${keptOf(from).content}\n${key}\n${prop}`;
    if (seen.has(id)) return;
    seen.add(id);
    const at = key.indexOf("\n");
    const [file, name] = [key.slice(0, at), key.slice(at + 1)];
    const module = modules.get(file);
    for (const slot of module?.slotTags.get(name) ?? []) {
      if (slot.prop === prop && slot.needs.every((one) => one === prop || from.has(one) || from.has("*"))) reached.push({ by: name, more: addedAt(key, file, slot.at, from), written: addedAt(key, file, slot.at, nothingAdded) });
    }
    for (const { to, prop: next, held, at: opening, except, rename } of module?.hands.get(name) ?? []) {
      const handed = except === undefined ? (held.props.includes(prop) ? next : undefined) : except.includes(prop) ? undefined : renamed(prop, rename);
      if (handed === undefined || isTooLong(handed)) continue;
      for (const target of targetsAt(file, name, to)) follow(target, handed, addedAt(key, file, opening, from), seen, reached);
    }
  };
  const carried = new Map<string, readonly Arrival[]>();
  const carry = (key: string, prop: string, from: Added): readonly Arrival[] => {
    const id = `${keptOf(from).id}\n${key}\n${prop}`;
    const known = carried.get(id);
    if (known !== undefined) return known;
    const reached: Arrival[] = [];
    follow(key, prop, from, new Set(), reached);
    carried.set(id, reached);
    return reached;
  };
  const loseAll = (): void => {
    for (const [file, { gives, takes }] of modules) for (const found of gives.values()) for (const { target, opening, names } of found) {
      if (!names.includes("children") || "held" in target || ("local" in target && !takes.has(target.local))) continue;
      const [component, ...others] = idsOf(reachedBy(file, target));
      if (component === undefined || others.length > 0 || modules.get(component.slice(0, component.indexOf("\n")))?.takes.has(component.slice(component.indexOf("\n") + 1)) !== true) continue;
      lose(file, opening, undefined, undefined, new Map([["children", "fixed"]]), component);
    }
    if (hasSlots || [...modules.values()].some(({ slotTags }) => slotTags.size > 0)) {
      const all = (file: string, name: string): Added => new Map([...(live.get(keyOf(file, name)) ?? [])].flatMap(([prop, follow]) => (follow.echo === true || isOwnName(prop) ? [] : [[prop, follow.handler && follow.moves !== true ? "handler" : "state"] as const])));
      const usesOf = new Map<string, Added[]>();
      for (const [file, { gives }] of modules) for (const [name, found] of gives) for (const { target, opening } of found) {
        const targets = targetsAt(file, name, target);
        const added = targets.length === 0 ? undefined : addedAt(keyOf(file, name), file, opening, all(file, name));
        for (const key of added === undefined ? [] : targets) {
          const uses = usesOf.get(key);
          if (uses === undefined) usesOf.set(key, [added as Added]);
          else uses.push(added as Added);
        }
      }
      for (const [file, { hands, slotTags, held }] of modules) {
        for (const [name, slots] of slotTags) for (const { at, tag, prop } of slots) {
          const spare = held.get(name)?.get(tag);
          const components = spare === undefined ? [] : idsOf(namedBy(modules, find, file, spare));
          if (components.length === 0) continue;
          const key = keyOf(file, name);
          const uses = prop === undefined ? [all(file, name)] : (usesOf.get(key) ?? []).filter((use) => !use.has(prop) || use.has("*"));
          for (const use of uses) for (const component of components) lose(file, at, undefined, name, addedAt(key, file, at, use), component);
        }
        for (const [name, found] of hands) for (const { to, prop, held: given, at, except } of found) {
          const components = except === undefined ? idsOf(namedBy(modules, find, file, given)) : [];
          if (components.length === 0 && (except !== undefined || given.elements.length === 0)) continue;
          const added = addedAt(keyOf(file, name), file, at, all(file, name));
          for (const target of targetsAt(file, name, to)) for (const { by, more, written } of carry(target, prop, added)) {
            const all = lost.get(file) ?? [];
            if (more.has("children") && !all.some((one) => one.at === at && one.given === prop && one.kind === "slot")) lost.set(file, [...all, { at, given: prop, prop: "children", component: "", by, kind: "slot" }]);
            for (const component of components) if (!isRefusedAtSlot(written, component)) lose(file, at, prop, by, more, component);
          }
        }
      }
    }
  };
  let isLost = false;
  return {
    get lost() {
      if (!isLost) loseAll();
      isLost = true;
      return lost;
    },
    live: byFile, contexts: moves, givers, written: inRows, unused, doubted, gets, always: new Map([...browserCalls].map(([key, names]) => [key, new Set([...names].filter((name) => isAlways(key, name)))])), runs, calledWith, asked: new Map([...browserCalls].filter(([key]) => !key.startsWith("context\n"))), tags: needed, together: followTogether(modules, find, tags, needed), neverGiven,
  };
}
