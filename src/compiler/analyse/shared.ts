import ss1400 from "../diagnostics/ss1400.ts";
import {
  functionIn,
  aliasedName,
  attributeValue,
  type BindingElement,
  type CallExpression,
  type ComponentFunction,
  entryOf,
  exportNameOfDeclaration,
  type Identifier,
  identifiersIn,
  isArrayLiteralExpression,
  isBindingElement,
  isBinaryExpression,
  isCallExpression,
  isElementAccessExpression,
  isNonNullExpression,
  isCalling,
  isConditionalExpression,
  isLiteralInitialiser,
  isIdentifier,
  isJsxAttribute,
  isJsxElementLike,
  isJsxExpression,
  isJsxOpeningElement,
  isJsxSelfClosingElement,
  isObjectBindingPattern,
  isObjectLiteralExpression,
  isPropertyAccessExpression,
  isShorthandRead,
  isVariableDeclaration,
  type JsxAttribute,
  jsxAttributeName,
  type JsxTagged,
  findJsxAttribute,
  moduleConstants,
  namespaceImports,
  type Node,
  providedContext,
  runeOf,
  unwrap,
  unwrapAll,
  valueImports,
  walk,
  functionNameOf,
  wrapped,
  holderOf,
  usedOf,
} from "../ts/nodes.ts";
import type { NameInfo, Names } from "./captures.ts";
import { isFunctionLike, ownNodes } from "./components.ts";
import { consumedBy, type ContextFact, type Fact, fieldPlace, fieldRead, isFollowed, makesLive, patternField, type SharedFact, sharedOf, usedAsShared, withMoves } from "./facts.ts";
import { contextId } from "./ids.ts";
import { failName, failNames } from "./failed.ts";
import { type ComponentWork, contains, guarded, liveComponents, rangeOf, refuse, reportAt, type Work } from "./index.ts";
import type { Channel, ChannelField, Picked, Range, StateVariable } from "./model.ts";
import type { Type } from "../ts/queries.ts";
import { assignmentOf, isCallee, readMask } from "./classify.ts";
import { isFirstValue, readsSource } from "./first.ts";
import { logical } from "./runs.ts";
import { accessOf, isFirst, runeCalls } from "./state.ts";
import { bitsOf } from "./unarrived.ts";

export type FieldWork = { -readonly [Key in keyof ChannelField]: ChannelField[Key] };

export interface ChannelWork extends Channel {
  fields: FieldWork[];
  literal: Node | undefined;
  // Entries of a value that follows which name no field: a spread, or a key in quotes.
  unnamed: Node[];
  writes: { range: Range; field: string }[];
  picked: Picked[] | undefined;
}

const isShared = (fact: Fact): fact is SharedFact => fact.kind === "store" || fact.kind === "context";

const ownContext = (work: Work, fact: ContextFact): ContextFact => withMoves(fact, work.input.contexts?.get(fact.name));

export function sharedNames(work: Work): ReadonlyMap<string, SharedFact> {
  const { tree, facts, file } = work.input;
  const found = new Map<string, SharedFact>();
  for (const { local, specifier, name } of valueImports(tree)) {
    const fact = facts?.get(specifier)?.get(name);
    if (fact !== undefined && isShared(fact)) found.set(local, fact);
  }
  for (const { name, declaration, value } of moduleConstants(tree)) {
    const own = sharedOf(value);
    if (own !== undefined) found.set(name, own.kind === "context" ? ownContext(work, { ...own, file, name: exportNameOfDeclaration(declaration, name) ?? name }) : own);
  }
  for (const { name } of moduleConstants(tree)) {
    const same = found.get(aliasedName(tree, name));
    if (same !== undefined) found.set(name, same);
  }
  for (const { local, specifier } of namespaceImports(tree)) {
    for (const [name, fact] of facts?.get(specifier) ?? []) if (isShared(fact)) found.set(`${local}.${name}`, fact);
  }
  return found;
}

const readerOf = (work: Work, fn: ComponentFunction): string => `${work.input.path ?? work.input.file}\n${functionNameOf(fn) ?? "default"}`;

export function usesShared(work: Work, fn: ComponentFunction): boolean {
  const consumed = consumedBy(fn);
  const live = new Set([...work.shared].filter(([name, fact]) => makesLive(fact, consumed.get(name), readerOf(work, fn), work.makers.get(fn))).map(([name]) => name));
  return usedAsShared(fn, live).size > 0;
}

export function readsBuiltContext(work: Work, fn: ComponentFunction): boolean {
  const built = new Set([...work.shared].filter(([, fact]) => fact.kind === "context" && (!fact.live || isFollowed(fact))).map(([name]) => name));
  return usedAsShared(fn, built).size > 0;
}

export function reflectedBy(work: Work, fn: ComponentFunction): string[] {
  const stores = new Set([...work.shared].filter(([, fact]) => fact.kind === "store" && fact.reflects).map(([name]) => name));
  return [...usedAsShared(fn, stores)].sort();
}

function providedBy(work: Work, opening: JsxTagged): string | undefined {
  const name = providedContext(opening);
  return name !== undefined && isIdentifier(name) && work.shared.get(name.text)?.kind === "context" ? name.text : undefined;
}

// `box?.size.width`, whose rest is skipped where there is no `box`.
const goesOn = (node: Node): boolean => {
  if (!isPropertyAccessExpression(node) || node.questionDotToken === undefined) return false;
  let at: Node = node;
  while (isNonNullExpression(at.parent)) at = at.parent;
  const { parent } = at;
  return (isPropertyAccessExpression(parent) || isElementAccessExpression(parent) || isCallExpression(parent)) && parent.expression === at && parent.questionDotToken === undefined;
};

function fieldState(component: ComponentWork, channel: ChannelWork, field: string, at: Node, place?: string): StateVariable {
  const known = channel.fields.find(({ name }) => name === field);
  if (channel.kind === "context" && goesOn(at)) channel.absent = true;
  const isHandler = isJsxExpression(at.parent) && isJsxAttribute(at.parent.parent) && /^on[A-Z]/.test(jsxAttributeName(at.parent.parent));
  const called = place !== undefined && (isCallee(at) || isHandler) ? { start: at.getStart(), place } : undefined;
  if (known?.state !== undefined) {
    if (called !== undefined) known.called ??= called;
    return known.state;
  }
  const range = rangeOf(at);
  const state: StateVariable = {
    name: `${channel.name}.${field}`,
    local: `$x${component.channels.indexOf(channel)}.${field}`,
    origin: channel.kind === "store" ? "store" : "context",
    bit: bitsOf(component),
    declaration: range,
    initialiser: { start: range.end, end: range.end },
    capture: undefined,
  };
  component.states.push(state);
  channel.fields.push({ name: field, state, value: undefined, mask: 1 << state.bit, ...(called !== undefined && { called }) });
  return state;
}

function channelOf(component: ComponentWork, kind: ChannelWork["kind"], name: string, id: string | undefined, context = name, followed?: string): ChannelWork {
  const known = component.channels.find((channel) => channel.kind === kind && channel.name === name);
  if (known !== undefined) return known;
  const channel: ChannelWork = { kind, name, id, around: false, fields: [], writes: [], context, followed, capture: undefined, absent: false, literal: undefined, unnamed: [], picked: undefined };
  component.channels.push(channel);
  return channel;
}

function readProvider(work: Work, component: ComponentWork, names: Names, name: string, opening: JsxTagged): void {
  const fact = work.shared.get(name) as SharedFact & { kind: "context" };
  if (component.channels.some((channel) => channel.kind === "provider" && channel.name === name)) {
    refuse(
      work,
      opening,
      `A second provider of \`${name}\` in one component`,
      "The live values stand on the root element of the component, which holds one set of them for each context.",
      `Make one \`<${name}.Provider>\` around both parts, or move this one to a component of its own.`,
    );
  }
  const attribute = findJsxAttribute(opening, "value");
  const value = attribute === undefined ? undefined : attributeValue(attribute);
  const literal = value === undefined ? undefined : unwrapAll(value);
  const channel = channelOf(component, "provider", name, contextId(work.input, fact), name, followedAt(fact));
  channel.around = opening.end <= (component.syntax.rootElement as Node).getStart();
  channel.literal = literal ?? opening.tagName;
  if (literal === undefined || !isObjectLiteralExpression(literal)) return;
  for (const entry of literal.properties) {
    const { name: key, value: given } = entryOf(entry) ?? {};
    const read = given === undefined ? undefined : unwrap(given);
    const own = read === undefined ? undefined : names.get(read)?.own;
    if (own?.kind === "failed") continue;
    if (given === undefined || read === undefined || key === undefined || !isIdentifier(key)) {
      if (channel.followed === undefined) reportAt(work, ss1400, entry, name, true);
      else channel.unnamed.push(entry);
      continue;
    }
    if (channel.followed !== undefined && fieldPlace(fact.moves, key.text) === undefined) continue;
    const isOwn = own?.kind === "state" && own.state.origin === undefined && own.state.local === undefined;
    const field: FieldWork = { name: key.text, state: isOwn && channel.followed === undefined ? own.state : undefined, value: isOwn ? undefined : rangeOf(given), mask: isOwn ? 1 << own.state.bit : 0 };
    if (isOwn && channel.followed !== undefined) field.value = rangeOf(given);
    channel.fields.push(field);
    if (field.value !== undefined) component.syntax.provided.push({ value: given, field });
  }
}

const followedAt = (fact: SharedFact): string | undefined => (fact.kind === "context" && fact.moves?.followed === true ? fact.moves.place : undefined);

export const holdsFunction = (work: Work, node: Node): boolean => {
  let found = functionIn(node, work.functions).written;
  walk(node, (inner) => {
    found ||= isFunctionLike(inner);
    return found ? false : undefined;
  });
  return found;
};

const callbacks: ReadonlySet<string> = new Set(["every", "filter", "find", "findIndex", "flatMap", "map", "reduce", "some", "toSorted"]);

const isCallback = ({ parent }: Node): boolean => isCallExpression(parent) && isPropertyAccessExpression(parent.expression) && callbacks.has(parent.expression.name.text);

// `list.map((one) => one.name)` calls its function and keeps none, unless that makes a function itself.
export const keepsFunction = (work: Work, node: Node): boolean => {
  let found = functionIn(node, work.functions).written;
  walk(node, (inner) => {
    found ||= isFunctionLike(inner) && !isCallback(inner);
    return found ? false : undefined;
  });
  return found;
};

export const isFunctionValue = (names: Names, value: Node): boolean => {
  const inner = unwrap(value);
  return isFunctionLike(inner) || names.get(inner)?.own?.kind === "function";
};

const firstMask = (component: ComponentWork): number => component.states.reduce((mask, state) => (isFirst(component, state) ? mask | (1 << state.bit) : mask), 0);

// A value with no state and no function in it is the same for as long as the page stands, so the build alone provides it.
function hasMoving(work: Work, component: ComponentWork, names: Names, value: Node): boolean {
  return holdsFunction(work, value) || (readMask(component, names, value) & ~firstMask(component)) !== 0 || identifiersIn(value).some((id) => ["function", "given"].includes(names.get(id)?.own?.kind ?? ""));
}

export const mayBeFresh = (work: Work): Node[] =>
  liveComponents(work).flatMap((component) => component.syntax.provided.flatMap(({ value, field, kept }) => (field.fresh === undefined && kept !== true && isWrittenField(work, component, field) ? [value] : [])));

// Whether it is proven that each read gives the same value while nothing changes. In doubt a call or an object is made once.
function isKept(component: ComponentWork, names: Names, value: Node): boolean {
  const inner = unwrapAll(value);
  const own = names.get(inner)?.own;
  if (own?.kind === "state") return own.state.origin !== "context";
  if (own?.kind === "derived") {
    const from = component.syntax.derivedCalls.get(own.derived)?.arguments[0];
    return from !== undefined && own.derived.accessors.every((accessor) => accessor === "") && isKept(component, names, from);
  }
  if (own !== undefined) return own.kind === "given";
  if (isIdentifier(inner)) return true;
  if (isConditionalExpression(inner)) return isKept(component, names, inner.whenTrue) && isKept(component, names, inner.whenFalse);
  if (isBinaryExpression(inner) && logical.has(inner.operatorToken.kind)) return isKept(component, names, inner.left) && isKept(component, names, inner.right);
  return isLiteralInitialiser(inner) && !isObjectLiteralExpression(inner) && !isArrayLiteralExpression(inner);
}

// Whether reading it calls something, also in what a derived value that it reads is made from.
function holdsCall(component: ComponentWork, names: Names, value: Node, seen: ReadonlySet<Node> = new Set()): boolean {
  let found = false;
  walk(value, (node) => {
    const own = names.get(node)?.own;
    const from = own?.kind === "derived" ? component.syntax.derivedCalls.get(own.derived)?.arguments[0] : undefined;
    found ||= isCalling(node) || (from !== undefined && !seen.has(from) && holdsCall(component, names, from, new Set([...seen, from])));
    return found ? false : undefined;
  });
  return found;
}

export function setFresh(work: Work, values: readonly Node[], types: ReadonlyMap<Node, Type>): void {
  for (const { syntax } of liveComponents(work)) {
    for (const { value, field, called } of syntax.provided) {
      const type = values.includes(value) ? types.get(value) : undefined;
      if (type !== undefined && (called === true || !work.input.queries.plain(type))) field.fresh = "made";
    }
  }
}

function isWrittenField(work: Work, component: ComponentWork, field: FieldWork): boolean {
  const context = component.channels.find(({ fields }) => fields.includes(field))?.context;
  const fact = context === undefined ? undefined : work.shared.get(context);
  const written = fact?.kind === "context" ? fact.moves?.written : undefined;
  return written?.has(field.name) === true || written?.has("*") === true;
}

export function settleProvided(work: Work, component: ComponentWork, names: Names): void {
  const { syntax } = component;
  for (const channel of component.channels.filter(({ kind }) => kind === "provider")) {
    const literal = channel.literal as Node;
    const isMoving = (value: Node): boolean => hasMoving(work, component, names, value);
    const given = isObjectLiteralExpression(literal) ? [...channel.unnamed, ...syntax.provided.filter(({ field }) => channel.fields.includes(field)).map(({ value }) => value)] : [literal];
    const isStill = channel.followed !== undefined && !given.some(isMoving);
    // What a spread holds may stand in the place of a field written before it.
    const [unnamed] = channel.unnamed.filter((entry) => isMoving(entry) || channel.fields.some(({ value }) => value !== undefined && value.end <= entry.getStart()));
    if (isStill) {
      syntax.provided = syntax.provided.filter(({ field }) => !channel.fields.includes(field));
      component.channels.splice(component.channels.indexOf(channel), 1);
    } else if (!isObjectLiteralExpression(literal)) reportAt(work, ss1400, literal, channel.name, false);
    else if (unnamed !== undefined) reportAt(work, ss1400, unnamed, channel.name, true);
  }
  // A handler reads the newest state when it is called, so only a function that a reader calls in a pass over the page has to follow.
  for (const given of syntax.provided) {
    const { value, field } = given;
    given.kept = isKept(component, names, value);
    given.called = holdsCall(component, names, value);
    const isFunction = isFunctionValue(names, value);
    const isWritten = isWrittenField(work, component, field);
    if (!isFunction || isWritten) field.mask = readMask(component, names, value);
    if (isFunction && isWritten) field.fresh = isFunctionLike(unwrap(value)) ? "made" : "named";
    if (!isFunction && isWritten && given.kept && component.states.some(({ called, bit }) => called === true && (field.mask & (1 << bit)) !== 0)) field.fresh = "handed";
  }
}

// The functions of a component that stand in such a field, or that only those call. Nothing ever runs them.
export function unreadFunctions(work: Work, component: ComponentWork, names: Names): Set<Node> {
  const inline = new Set<Node>();
  const values: Node[] = [];
  ownNodes(component.fn, (node) => {
    if (!isJsxOpeningElement(node) && !isJsxSelfClosingElement(node)) return;
    const name = providedBy(work, node);
    const fact = name === undefined ? undefined : work.shared.get(name);
    const unread = fact?.kind === "context" ? fact.moves?.unread : undefined;
    const attribute = unread === undefined ? undefined : findJsxAttribute(node, "value");
    const given = attribute === undefined ? undefined : attributeValue(attribute);
    const literal = given === undefined ? undefined : unwrapAll(given);
    if (literal === undefined || !isObjectLiteralExpression(literal)) return;
    for (const entry of literal.properties) {
      const { name: key, value } = entryOf(entry) ?? {};
      if (key === undefined || value === undefined || !isIdentifier(key) || unread?.has(key.text) !== true || !isFunctionValue(names, value)) continue;
      values.push(value);
      if (isFunctionLike(unwrap(value))) inline.add(unwrap(value));
    }
  });
  if (values.length === 0) return inline;
  const uses = identifiersIn(component.fn).flatMap((id) => {
    const own = names.get(id)?.own;
    return own?.kind === "function" && !contains(own.fn.declaration, id) ? [{ id, fn: own.fn.fn as Node }] : [];
  });
  const named = new Set(uses.map(({ fn }) => fn));
  for (let size = -1; size !== named.size; ) {
    size = named.size;
    for (const { id, fn } of uses) if (![...values, ...named].some((part) => contains(part, id))) named.delete(fn);
  }
  return new Set([...inline, ...named]);
}

// The site-wide search follows names, and what it could not follow would keep its first value with no word.
export function checkBuiltProvider(work: Work, component: ComponentWork, names: Names, attribute: JsxAttribute): void {
  const opening = attribute.parent.parent as JsxTagged;
  const name = providedBy(work, opening);
  const fact = name === undefined ? undefined : work.shared.get(name);
  const value = attributeValue(attribute);
  if (name === undefined || value === undefined || fact?.kind !== "context" || fact.live) return;
  const unread = fact.moves?.unread ?? new Set<string>();
  const literal = unwrapAll(value);
  if (!isObjectLiteralExpression(literal) && unread.has("*")) return;
  const isUnread = (id: Node): boolean => isObjectLiteralExpression(literal) && literal.properties.some((entry) => entry.getStart() <= id.getStart() && id.end <= entry.end && unread.has(nameIn(entry)));
  const read = identifiersIn(value).find((id) => !isInJsx(id, value) && !isUnread(id) && (readMask(component, names, id) & ~firstMask(component)) !== 0);
  if (read === undefined) return;
  refuse(
    work,
    read,
    `State that reaches the value of \`<${name}.Provider>\` by a way the compiler does not follow`,
    "It follows a value from `$state`, `$derived`, a resource, a store, a context or a live prop, by the name it has in this component.",
    `Name the value first, \`const ${read.text}Now = $derived(…);\`, and give it as a field: \`value={{ ${read.text}: ${read.text}Now }}\`.`,
  );
}

// A part that is shown later takes its first values from the page as the build wrote it, and the provider may hold another value by then.
export function refuseLateFirsts(work: Work): void {
  for (const component of work.components) {
    const { place } = component;
    if (place === undefined) continue;
    const isAway = place.hideable || place.rowed;
    for (const call of runeCalls(component)) {
      const [initial] = call.arguments;
      if (runeOf(call) !== "$state" || initial === undefined) continue;
      let found: { name: string; what: string; why: string } | undefined;
      readsSource(initial, (id, source) => {
        if (!isVariableDeclaration(source)) return false;
        const { name, initializer } = source;
        const used = usedOf(initializer);
        const [context] = used?.call.arguments ?? [];
        const fact = context !== undefined && isIdentifier(context) ? work.shared.get(context.text) : undefined;
        if (!isAway || fact?.kind !== "context") return false;
        const fields = used?.field !== undefined ? [used.field] : isObjectBindingPattern(name) ? name.elements.filter((element) => element.name?.getText() === id.text).map(patternField) : (fieldRead(id) ?? []);
        for (const field of fields) {
          const from = fieldPlace(fact.moves, field, readerOf(work, component.fn), work.makers.get(component.fn));
          if (from !== undefined) found ??= { name: field, what: "field", why: `It follows state because of ${from}` };
        }
        return found !== undefined;
      });
      if (found === undefined) continue;
      const { name, what, why } = found;
      const declaration = isVariableDeclaration(call.parent) ? call.parent : undefined;
      const own = declaration?.name.getText() ?? "value";
      const follow = declaration !== undefined && isFirstValue(declaration) ? `Follow the ${what}, \`const ${own} = $derived(${initial.getText()});\`. Where the first value is meant, keep` : "Keep";
      refuse(
        work,
        initial,
        `A first value of \`${own}\` that reads the ${what} \`${name}\`, in a component that may stand in a branch or a row that is shown later,`,
        `${why}, so by then it may hold another value than the one the build wrote.`,
        `${follow} the part in the page from the start and hide it: \`<div hidden={!open}>\` in the place of \`{open && <div>}\`.`,
      );
    }
  }
}

function nameIn(entry: Node): string {
  const name = entryOf(entry as Parameters<typeof entryOf>[0])?.name;
  return name !== undefined && isIdentifier(name) ? name.text : "*";
}

function isInJsx(node: Node, within: Node): boolean {
  for (let outer = node; outer !== within; outer = outer.parent) if (isJsxElementLike(outer)) return true;
  return false;
}

function contextRead(work: Work, info: NameInfo): string | undefined {
  const start = info.declaration?.start;
  if (start === undefined || info.class !== "instance") return undefined;
  return liveComponents(work).map(({ syntax }) => syntax.consumers.get(start)).find((context) => context !== undefined);
}

// A name that a pattern takes from a context of the build is that field, and follows it where a provider makes it follow.
function readPicked(work: Work, component: ComponentWork, context: string, fact: SharedFact & { kind: "context" }, element: BindingElement): void {
  const field = patternField(element);
  const place = fieldPlace(fact.moves, field, readerOf(work, component.fn), work.makers.get(component.fn));
  if (place === undefined) return;
  const { name, initializer } = element;
  const { consumers, picked } = component.syntax;
  const others = [...picked].filter(([start, taken]) => taken.field === field && consumers.get(start) === context);
  const isPlain = initializer === undefined ? others.every(([, { fallback }]) => fallback === undefined) : others.length === 0 && isLiteralInitialiser(unwrap(initializer));
  if (field !== "*" && name !== undefined && isIdentifier(name) && isPlain) {
    consumers.set(element.getStart(), context);
    picked.set(element.getStart(), { field, fallback: initializer?.getText() });
    return;
  }
  failNames(work.components, element);
  const variable = `${context[0]?.toLowerCase()}${context.slice(1)}`;
  refuse(
    work,
    element,
    `\`${element.getText()}\` in a pattern on \`$use(${context})\`, where ${field === "*" ? "a field" : `\`${field}\``} follows state because of ${place},`,
    "A name in a pattern follows its field. It may be another name than the field has, and have a default that is a literal, once for a field.",
    field === "*"
      ? `Name each field that is needed in the pattern, or write \`const ${variable} = $use(${context});\` and read \`${variable}.field\`. If the component wants the first value alone, let the provider keep it: \`let first = $state(value);\`.`
      : `Take \`${field}\` alone, \`const { ${field} } = $use(${context});\`, and work out the rest from it: \`const own = ${field} ?? …;\`.`,
  );
}

export function readConsumers(work: Work): void {
  for (const component of liveComponents(work)) {
    ownNodes(component.fn, guarded((node) => {
      if (runeOf(node) !== "$use" || !isCallExpression(node)) return undefined;
      const [argument] = node.arguments;
      const fact = argument !== undefined && isIdentifier(argument) ? work.shared.get(argument.text) : undefined;
      if (fact?.kind !== "context" || !fact.live) return undefined;
      const declaration = holderOf(node);
      const field = isVariableDeclaration(declaration) ? usedOf(declaration.initializer)?.field : undefined;
      if (field !== undefined && isFollowed(fact)) {
        if (fieldPlace(fact.moves, field, readerOf(work, component.fn), work.makers.get(component.fn)) !== undefined) component.syntax.fieldUses.set(node, field);
        return undefined;
      }
      if (isFollowed(fact) && isVariableDeclaration(declaration) && isObjectBindingPattern(declaration.name)) {
        for (const element of declaration.name.elements) readPicked(work, component, (argument as Identifier).text, fact, element);
        return undefined;
      }
      if (field !== undefined || !isVariableDeclaration(declaration) || !isIdentifier(declaration.name)) {
        const context = (argument as Identifier).text;
        if (isVariableDeclaration(declaration)) failNames(work.components, declaration);
        refuse(
          work,
          node,
          followedAt(fact) === undefined ? "A live context that is not read as `const name = $use(Context)`" : `A read of a context other than \`const name = $use(Context)\`, where the value follows state because of ${followedAt(fact)},`,
          "Its fields change, and names taken out of it would keep the first values.",
          `Write \`const ${context[0]?.toLowerCase()}${context.slice(1)} = $use(${context});\` and read the fields from it: \`${context[0]?.toLowerCase()}${context.slice(1)}.field\`.`,
        );
      }
      component.syntax.consumers.set(declaration.getStart(), (argument as Identifier).text);
      return undefined;
    }));
  }
}

const throughProvider = (text: string, field: string): string => {
  const on = `on${field.charAt(0).toUpperCase()}${field.slice(1)}Change`;
  return `Give a function in the value too, \`value={{ ${field}, ${on} }}\`, call it here with the new value, \`${text}.${on}(…)\`, and assign the state in the component that has it. In a \`$context.live\`, a field that is a \`$state\` of every provider can be assigned.`;
};

// What to write for a change inside a field that readers may not assign, or undefined for one that they may.
export function readOnlyFix(work: Work, component: ComponentWork, state: StateVariable, text: string, inBody: boolean): string | undefined {
  const channel = component.channels.find(({ kind, fields }) => kind === "context" && fields.some((field) => field.state === state));
  const context = channel?.context === undefined ? undefined : (work.shared.get(channel.context) as (SharedFact & { kind: "context" }) | undefined);
  const field = text.slice(text.lastIndexOf(".") + 1);
  if (context === undefined || (followedAt(context) === undefined && !context.moves?.fixed.has(field))) return undefined;
  if (!inBody) return throughProvider(text.slice(0, text.lastIndexOf(".")), field);
  return `\`${text}\` belongs to the provider, and the body runs only in the build. Work the value out where \`<${channel?.context}.Provider>\` stands and give it in \`value\`. To change it in the browser, call a function of the provider from a handler.`;
}

// `$use(Name).field` is a constant made from the context, whose name stands where the call is.
function followUse(work: Work, component: ComponentWork, names: Map<Node, NameInfo>, call: CallExpression, field: string): void {
  const argument = call.arguments[0] as Identifier;
  const fact = work.shared.get(argument.text) as SharedFact & { kind: "context" };
  const info = names.get(argument);
  if (info === undefined) return;
  const place = followedAt(fact);
  const channel = channelOf(component, "context", argument.text, contextId(work.input, fact), argument.text, place);
  channel.picked ??= [];
  channel.picked.push({ range: rangeOf(call), shorthand: false, field, local: undefined, fallback: undefined });
  names.set(argument, { ...info, class: "own", own: { kind: "state", state: fieldState(component, channel, field, wrapped(call).parent, place) } });
}

export function resolveShared(work: Work, names: Map<Node, NameInfo>): void {
  for (const component of liveComponents(work)) {
    ownNodes(component.fn, guarded((node) => {
      const usedFor = component.syntax.fieldUses.get(node);
      if (usedFor !== undefined) {
        followUse(work, component, names, node as CallExpression, usedFor);
        return undefined;
      }
      const info = isIdentifier(node) ? names.get(node) : undefined;
      if (info === undefined) return undefined;
      const text = (node as Identifier).text;
      const member = isPropertyAccessExpression(node.parent) && node.parent.expression === node ? work.shared.get(`${text}.${node.parent.name.text}`) : undefined;
      if (info.class === "bundled" && (member?.kind === "store" || member?.live === true)) {
        const name = (node.parent as { name?: { text: string } }).name?.text ?? "name";
        names.set(node, failName(info));
        refuse(
          work,
          node.parent,
          `A store or a live context read through \`import * as ${text}\``,
          "The compiler follows a store and a context by the name they are imported with.",
          `Import it by its name, \`import { ${name} } from "…";\`, and write \`${name}\` in the place of \`${text}.${name}\`.`,
        );
      }
      const store = info.class === "bundled" && work.shared.get(text)?.kind === "store";
      const consumed = store ? undefined : contextRead(work, info);
      if (!store && consumed === undefined) return undefined;
      const context = consumed === undefined ? undefined : work.shared.get(consumed);
      const place = context === undefined ? undefined : followedAt(context);
      const { parent } = store ? node : wrapped(node);
      if (isVariableDeclaration(parent) && parent.name === node) return undefined;
      const taken = component.syntax.picked.get(info.declaration?.start ?? -1);
      if (consumed !== undefined && context !== undefined && taken !== undefined) {
        if (isBindingElement(parent) && parent.name === node) return undefined;
        const channel = channelOf(component, "context", consumed, contextId(work.input, context as SharedFact & { kind: "context" }), consumed, place);
        channel.picked ??= [];
        channel.picked.push({ range: rangeOf(node), shorthand: isShorthandRead(node as Identifier), local: text, ...taken });
        names.set(node, { ...info, class: "own", own: { kind: "state", state: fieldState(component, channel, taken.field, node, place) } });
        return undefined;
      }
      // A field that no provider makes follow is a value of the build, as in a context that follows nothing.
      if (context !== undefined && isFollowed(context) && !makesLive(context, fieldRead(node), readerOf(work, component.fn), work.makers.get(component.fn))) return undefined;
      if (!isPropertyAccessExpression(parent) || unwrapAll(parent.expression) !== node || parent.name.text === "$") {
        names.set(node, failName(info));
        refuse(
          work,
          node,
          `A use of the ${store ? "store" : place === undefined ? "live context" : "context"} \`${text}\` other than \`${text}.field\` in a component${place === undefined ? "" : `, where the value follows state because of ${place},`}`,
          "The page follows the fields one by one, so each has to be named where it is read.",
          store
            ? `Read or assign the fields by name, \`${text}.count\` or \`${text}.count = 1\`, and pass a function the fields it needs. To replace every field, assign each, or do it in a function of the module that declares \`${text}\`.`
            : `Read the fields by name, \`${text}.size\`, and pass on what is needed: \`size={${text}.size}\`.`,
        );
      }
      const fact = consumed === undefined ? undefined : (work.shared.get(consumed) as SharedFact & { kind: "context" });
      const field = parent.name.text;
      const given = fact?.moves?.fixed.get(field);
      const assigned = given === undefined && place === undefined ? undefined : assignmentOf(parent);
      if (assigned !== undefined) {
        names.set(node, failName(info));
        refuse(
          work,
          assigned,
          `An assignment to \`${text}.${field}\`, a field that is read-only,`,
          `Its value belongs to the provider: ${given ?? place} gives something other than a \`$state\` that readers may assign.`,
          throughProvider(text, field),
        );
      }
      const channel = channelOf(component, store ? "store" : "context", text, fact === undefined ? undefined : contextId(work.input, fact), consumed, place);
      names.set(node, { ...info, class: store ? "bundled" : "own", own: { kind: "state", state: fieldState(component, channel, field, parent, place) } });
      return undefined;
    }));
    ownNodes(component.fn, guarded((node) => {
      if (!isJsxOpeningElement(node) && !isJsxSelfClosingElement(node)) return undefined;
      const name = providedBy(work, node);
      const fact = name === undefined ? undefined : work.shared.get(name);
      if (name !== undefined && fact?.kind === "context" && fact.live) readProvider(work, component, names, name, node);
      return undefined;
    }));
    for (const channel of component.channels.filter(({ kind, followed }) => kind === "context" && followed !== undefined)) {
      const fact = work.shared.get(channel.context);
      if (channel.fields.some(({ name, called }) => called !== undefined || (fact?.kind === "context" && fact.moves?.functions.has(name) === true))) channel.takes = true;
    }
  }
}

export const isProviderValue = (work: Work, attribute: JsxAttribute): boolean => providedBy(work, attribute.parent.parent as JsxTagged) !== undefined;

export function sendsOf(component: { channels: readonly Channel[] }, mask: number): number {
  return component.channels.reduce((all, { fields }, index) => (fields.some((field) => (mask & field.mask) !== 0) ? all | (1 << index) : all), 0);
}

export function findWrites(component: ComponentWork, names: Names, roots: readonly Node[]): void {
  const found = new Set<Node>();
  for (const root of roots) {
    walk(root, (node) => {
      const own = names.get(node)?.own;
      if (own?.kind !== "state" || (own.state.origin !== "store" && own.state.origin !== "context")) return undefined;
      const access = accessOf(node, own.state);
      const channel = component.channels.find(({ kind, fields }) => kind !== "provider" && fields.some(({ state }) => state === own.state));
      if (assignmentOf(access) === undefined || found.has(access) || channel === undefined) return undefined;
      found.add(access);
      channel.writes.push({ range: rangeOf(access), field: own.state.name.slice(channel.name.length + 1) });
      return undefined;
    });
  }
}
