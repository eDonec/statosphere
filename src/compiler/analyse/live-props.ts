import { isStill } from "./first.ts";
import { keepsFunction, readsBuiltContext } from "./shared.ts";
import type { Diagnostic } from "../diagnostics/index.ts";
import ss1131 from "../diagnostics/ss1131.ts";
import ss1141 from "../diagnostics/ss1141.ts";
import {
  importedAs,
  isOwnName,
  partsOf,
  spareAt,
  spares,
  attributeValue,
  calledTags,
  groups,
  renamed,
  type Renaming,
  slotUses,
  type BindingElement,
  type ComponentFunction,
  type Expression,
  functionNameOf,
  functionIn,
  handlerIn,
  type HandlerSource,
  handlerProps,
  handlerAt,
  isHandlerName,
  isBindingElement,
  isIdentifier,
  isJsxAttribute,
  isJsxExpression,
  isWrapper,
  isJsxSpreadAttribute,
  isLiteralInitialiser,
  isObjectBindingPattern,
  isElementAccessExpression,
  isPropertyAccessExpression,
  isShorthandRead,
  isStringLiteral,
  type JsxAttribute,
  type JsxSpreadAttribute,
  jsxOpenings,
  propAt,
  propsBase,
  type JsxTagged,
  jsxAttributeName,
  jsxTagName,
  type Node,
  unwrap,
  walk,
  unwrapAll,
  type JsxElement,
  type JsxSelfClosingElement,
  openingOf,
  declaredNames,
} from "../ts/nodes.ts";
import { assignmentOf, bindingAt, isClientCode, isComputedConstant, regionOf } from "./classify.ts";
import type { NameInfo, Names } from "./captures.ts";
import { isFunctionLike, ownNodes, placeOf } from "./components.ts";
import { refuseBuildAttribute } from "./bindings.ts";
import { failNames, isFailedTag } from "./failed.ts";
import { contains, attempt, type ComponentWork, guarded, isRefusedIn, leave, liveComponents, rangeOf, refuse, reportAt, reportForm, type TakenWork, type Work } from "./index.ts";
import { factOf } from "./load.ts";
import { fieldPlace, type SharedFact, splitFollowed } from "./facts.ts";
import type { Binding, Mix, StateVariable } from "./model.ts";
import { type Follow, isReached } from "./passes.ts";
import { isHostElement } from "./tags.ts";
import { bitsOf, ownBitOf } from "./unarrived.ts";
import type { Type } from "../ts/queries.ts";
import { isStarted, keepsInstance, literalText, rowRoot } from "./parts.ts";
import { listsIn } from "./rows.ts";
import { accessOf } from "./state.ts";

export const givenByAny = (work: Work, fn: ComponentFunction): ReadonlyMap<string, Follow> | undefined => work.input.followed?.get(functionNameOf(fn) ?? "default");

const isMadeWith = (follow: Follow, makers: ReadonlyMap<string, string>): boolean => [...makers].every(([prop, maker]) => follow.tags?.get(prop)?.has(maker) !== false);

// Whether some prop follows state only in uses that give other functions than the ones this form is made for.
export const isPartlyFixed = (work: Work, fn: ComponentFunction): boolean => {
  const makers = work.makers.get(fn);
  return makers !== undefined && [...(givenByAny(work, fn)?.values() ?? [])].some((follow) => !isMadeWith(follow, makers));
};

// The props that follow state only in uses with other functions, as the component reads them.
export function readsFixed(work: Work, fn: ComponentFunction): string[] {
  const own = givenTo(work, fn);
  const pattern = fn.parameters[0]?.name;
  const rest = pattern !== undefined && isObjectBindingPattern(pattern) ? pattern.elements.find(({ dotDotDotToken }) => dotDotDotToken !== undefined)?.name : pattern;
  return splitFollowed(givenByAny(work, fn)).live.filter((prop) => own?.has(prop) !== true).flatMap((prop) => {
    const element = elementFor(fn, prop);
    if (element?.name !== undefined) return declaredNames(element.name).map(({ text }) => text);
    return rest !== undefined && isIdentifier(rest) ? [`${rest.text}[${JSON.stringify(prop)}]`] : [];
  });
}

// A form that only a use with some prop reaches is given what those uses give.
export function givenTo(work: Work, fn: ComponentFunction): ReadonlyMap<string, Follow> | undefined {
  const given = givenByAny(work, fn);
  if (given === undefined) return undefined;
  const needs = work.needs.get(fn) ?? [];
  const makers = work.makers.get(fn) ?? new Map<string, string>();
  // A function that gets only values that never change follows nothing.
  if (needs.length === 0 && makers.size === 0) return [...given.values()].some((follow) => follow.echo !== true || follow.given.size > 0) ? given : new Map();
  const reached = [...given].filter(([, follow]) => isReached(follow, needs) && isMadeWith(follow, makers));
  return new Map(makers.size === 0 || reached.some(([, follow]) => follow.echo !== true) ? reached : []);
}

// The places back to the state stand in a clause of their own, which ends where the sentence goes on.
const said = (place: string): string => (place.includes(", which takes ") ? `${place},` : place);

export function passedTo(work: Work, fn: ComponentFunction, name?: string): string {
  const given = givenTo(work, fn);
  const follow = name === undefined ? given?.values().next().value : given?.get(name);
  return follow === undefined ? "" : `, to which ${said(follow.place)} passes ${follow.handler ? "a handler" : "state"},`;
}

function followedField(work: Work, component: ComponentWork, read: StateVariable): { field: string; place: string; name: string } | undefined {
  const channel = component.channels.find(({ kind, followed, fields }) => kind === "context" && followed !== undefined && fields.some(({ state }) => state === read));
  if (channel?.followed === undefined) return undefined;
  const field = read.name.slice(channel.name.length + 1);
  const fact = work.shared.get(channel.context);
  const place = (fact?.kind === "context" ? fieldPlace(fact.moves, field) : undefined) ?? channel.followed;
  return { field, place, name: channel.picked === undefined ? read.name : field };
}

// Where a value that a spread reads gets its state, when that is not in the component itself.
export function sourceOf(work: Work, component: ComponentWork, states: readonly StateVariable[]): string {
  for (const state of states) {
    const read = followedField(work, component, state);
    if (read !== undefined) return ` The field \`${read.field}\` follows state because of ${read.place}.`;
  }
  return "";
}

// An error in a component that only a parent makes live names that parent, which is often in another file.
export function explainFollowed(work: Work): Diagnostic[] {
  return withoutOwnNames(work, work.diagnostics.map((diagnostic) => explainSpread(work, explainPassed(work, diagnostic))));
}

// `class/render` is a name of the compiler, which no message shows.
function withoutOwnNames(work: Work, diagnostics: Diagnostic[]): Diagnostic[] {
  if (diagnostics.length === 0) return diagnostics;
  const written = jsxOpenings(work.input.tree).flatMap(({ attributes }) => attributes.properties.filter(isJsxAttribute).map(jsxAttributeName));
  const names = [...new Set([...written, ...work.components.flatMap(({ fn }) => [...(givenTo(work, fn)?.keys() ?? [])])])].filter(isOwnName).sort((one, other) => other.length - one.length);
  const plain = (text: string): string => names.reduce((said, name) => {
    const [own, ...way] = partsOf(name);
    return said.replaceAll(`\`${name}\``, `\`${own}\` of the element in \`${way.at(-1)}\``).replaceAll(name, own);
  }, text);
  return names.length === 0 ? diagnostics : diagnostics.map((one) => ({ ...one, message: plain(one.message), ...(one.fix !== undefined && { fix: plain(one.fix) }) }));
}

// Where only a use that gives some prop comes to this form, and a spread is why a use counts as giving it.
function explainSpread(work: Work, diagnostic: Diagnostic): Diagnostic {
  const component = componentAt(work, diagnostic);
  if (component === undefined) return diagnostic;
  const given = [...(givenTo(work, component.fn)?.values() ?? [])];
  for (const name of work.needs.get(component.fn) ?? []) {
    const place = given.map(({ doubts }) => doubts?.get(name)).find((found) => found !== undefined);
    if (place !== undefined) return { ...because(diagnostic, `This use counts as one that gives \`${name}\`, because the spread of ${said(place)} may hold it.`), fix: `${diagnostic.fix ?? ""} If the spread never holds \`${name}\`, write \`${name}={undefined}\` after it.`.trim() };
  }
  return diagnostic;
}

function componentAt(work: Work, diagnostic: Diagnostic): ComponentWork | undefined {
  if (diagnostic.file !== work.input.file || diagnostic.severity !== "error") return undefined;
  return work.components.find(({ fn }) => fn.getStart() <= diagnostic.start && diagnostic.start < fn.end);
}

function explainPassed(work: Work, diagnostic: Diagnostic): Diagnostic {
  const component = componentAt(work, diagnostic);
  const called = diagnostic.code === "SS1134" ? component?.syntax.gives.find(({ attribute, value }) => !isHandlerName(jsxAttributeName(attribute)) && value.getStart() <= diagnostic.start && diagnostic.start < value.end) : undefined;
  if (called !== undefined) return because(diagnostic, `\`<${jsxTagName(called.attribute.parent.parent as JsxTagged)}>\` calls \`${jsxAttributeName(called.attribute)}\` in the browser too.`);
  if (component === undefined || isExplained(diagnostic)) return diagnostic;
  const { states, receives, channels, syntax } = component;
  // A field that a pattern takes is read by its own name.
  const named = (state: StateVariable): string => channels.find(({ picked, fields }) => picked !== undefined && fields.some((field) => field.state === state))?.fields.find((field) => field.state === state)?.name ?? state.name;
  const isNamed = (state: StateVariable): boolean => diagnostic.message.includes(`\`${state.name}\``) || diagnostic.message.includes(`\`${named(state)}\``);
  const waiting = diagnostic.code === "SS1104" || diagnostic.code === "SS1105" ? [...syntax.waiting].find(isNamed) : undefined;
  if (waiting !== undefined) return { ...diagnostic, message: `${diagnostic.message}${becauseLate(component, waiting.name)}` };
  const code = codeOf(component, diagnostic);
  const isRead = (state: StateVariable): boolean => holdsName(code, named(state));
  const isOwn = ({ origin }: StateVariable): boolean => origin === undefined;
  // What the text of a page alone gets wrong has nothing to do with who passes state.
  const isAboutState = diagnostic.code === "SS1001" || diagnostic.code > "SS1030";
  const candidates = states.some(isNamed) ? states.filter(isNamed) : isAboutState && !states.some((state) => isOwn(state) && isRead(state)) ? states.filter(isRead) : [];
  for (const state of candidates) {
    const found = state.origin === "context" ? followedField(work, component, state) : undefined;
    if (found !== undefined) return withFirst(because(diagnostic, `The field \`${found.field}\` follows state because of ${found.place}.`), component, found.name);
  }
  const given = givenTo(work, component.fn);
  const [received] = receives.filter(({ state }) => state !== undefined && candidates.includes(state));
  const taken = [...(given ?? [])].find(([name, { handler }]) => handler && isAboutState && holdsName(code, name))?.[0];
  const prop = received?.prop ?? taken ?? (diagnostic.code === "SS1001" ? given?.keys().next().value : undefined);
  const follow = prop === undefined ? undefined : given?.get(prop);
  if (follow !== undefined) {
    const explained = because(diagnostic, `The prop \`${prop}\` ${follow.handler ? (isHandlerName(prop ?? "") ? "is a handler" : "is a function that the browser calls too") : "follows state"}, because ${said(follow.place)} passes it.`);
    return follow.handler || received?.state === undefined ? explained : withFirst(explained, component, received.state.name);
  }
  const [first] = isAboutState && !states.some(isOwn) && !hasOwnCode(component) ? (given?.values() ?? []) : [];
  if (first === undefined) {
    const [read] = isAboutState && !states.some(isOwn) && !hasOwnCode(component) ? states.flatMap((state) => followedField(work, component, state) ?? []) : [];
    return read === undefined ? diagnostic : because(diagnostic, `\`${component.name}\` runs in the browser, because it reads the field \`${read.field}\`, which follows state because of ${read.place}.`);
  }
  return because(diagnostic, `\`${component.name}\` runs in the browser, because ${said(first.place)} passes it ${first.handler ? "a handler" : "state"}.`);
}

const isExplained = ({ message }: Diagnostic): boolean => / because of `<|, to which `</.test(message);

const because = (diagnostic: Diagnostic, reason: string): Diagnostic => ({ ...diagnostic, message: `${diagnostic.message} ${reason}` });

const holdsName = (code: string, name: string): boolean => code.split(/[^\w$.]+/).some((word) => word === name || word.startsWith(`${name}.`));

// The code of a report, with that of each constant it reads.
function codeOf({ fn, derived }: ComponentWork, { start, end }: Diagnostic): string {
  const { text } = fn.getSourceFile();
  const found = [text.slice(start, end)];
  const left = new Set(derived);
  for (const code of found) {
    for (const constant of left) {
      if (!constant.names.some((name) => holdsName(code, name))) continue;
      left.delete(constant);
      found.push(text.slice(constant.expression.start, constant.expression.end));
    }
  }
  return found.join("\n");
}

const hasOwnCode = ({ effects, clients, resources, handlers }: ComponentWork): boolean => effects.length + clients.length + resources.length > 0 || handlers.some(({ source }) => source.kind !== "given");

function withFirst(diagnostic: Diagnostic, component: ComponentWork, name: string): Diagnostic {
  if (diagnostic.code !== "SS1104" && diagnostic.code !== "SS1105") return diagnostic;
  if (diagnostic.code === "SS1104" && component.late) return diagnostic;
  const late = component.late ? becauseLate(component, name) : "";
  const read = late === "" ? "read that" : "write `$derived` over that";
  return { ...diagnostic, message: `${diagnostic.message}${late}`, fix: `${diagnostic.fix}\nWhere the first value is enough, keep it and ${read}: \`let first = $state(${name});\`.` };
}

const becauseLate = ({ name, place }: ComponentWork, value: string): string => ` Such a value is not followed on its own in \`${name}\`, because of ${place?.lateBy}: the build may have no \`${value}\` there.`;

const isLive = ({ origin }: StateVariable): boolean => origin === "live";

function propsRead(work: Work, fn: ComponentFunction): string[] {
  const pattern = fn.parameters[0]?.name;
  if (pattern === undefined) return [];
  const found = new Set<string>();
  if (isObjectBindingPattern(pattern)) {
    for (const element of pattern.elements) {
      const key = element.propertyName ?? element.name;
      if (element.dotDotDotToken !== undefined || key === undefined || !(isIdentifier(key) || isStringLiteral(key))) reportForm(work, element, "A rest element or a computed name in the props of a component that a client-list row starts", "The row passes each prop by its name, so the compiler has to see the names.", "Name each prop that the component reads: `({ id, label })`.");
      else found.add(key.text);
    }
  } else if (isIdentifier(pattern)) {
    walk(fn, (node) => {
      if (isPropertyAccessExpression(node) && isIdentifier(node.expression) && node.expression.text === pattern.text) found.add(node.name.text);
      return undefined;
    });
  }
  return [...found];
}

const handlersOf = (work: Work, fn: ComponentFunction): readonly string[] =>
  [...handlerProps(fn, (context) => work.shared.get(context)?.kind === "context" && (work.shared.get(context) as SharedFact & { kind: "context" }).live).keys()];

function readTaken(work: Work, component: ComponentWork): void {
  const { fn, syntax } = component;
  const props = new Set([...handlersOf(work, fn), ...splitFollowed(givenTo(work, fn)).handlers]);
  for (const attribute of jsxOpenings(fn).flatMap(({ attributes }) => attributes.properties.filter(isJsxAttribute))) {
    const attached = isHostElement(work.tags, attribute.parent.parent as JsxTagged) && isHandlerName(jsxAttributeName(attribute)) ? handlerAt(attributeValue(attribute)) : undefined;
    if (attached !== undefined) props.add(attached);
    else if (isGiven(work, component, attribute)) for (const prop of givenIn(work, attribute).props) props.add(prop);
  }
  for (const prop of [...props].sort()) {
    const taken: TakenWork = { prop, reads: [] };
    component.takes.push(taken);
    const element = elementFor(fn, prop);
    if (element === undefined) continue;
    syntax.own.set(element.getStart(), { kind: "given", taken });
  }
}

function elementFor(fn: ComponentFunction, prop: string): BindingElement | undefined {
  const pattern = fn.parameters[0]?.name;
  return pattern !== undefined && isObjectBindingPattern(pattern) ? pattern.elements.find((entry) => keyOf(entry) === prop) : undefined;
}

function refuseDefault(work: Work, fn: ComponentFunction, prop: string): void {
  const value = elementFor(fn, prop)?.initializer;
  if (value !== undefined && !isHandlerName(prop)) {
    const named = isIdentifier(value) ? value.text : "write";
    reportForm(
      work,
      value,
      `A default of the function \`${prop}\`${passedTo(work, fn, prop).replace("passes a handler", "passes a function")}`,
      "The browser takes the function from the parent, and has no default where the parent gives none.",
      `Remove the default and choose where it is called: \`(${prop} ?? ${named})(…)\`.${named === "write" ? ` Name the default first, at module scope: \`const write = …;\`.` : ""}`,
    );
  } else if (value !== undefined) {
    reportForm(
      work,
      value,
      `A default of the handler \`${prop}\`${passedTo(work, fn, prop)}`,
      "A handler that no parent gives is absent in the browser, where the default would not be.",
      `Remove the default and choose where the handler is used: \`onClick={${prop} ?? (() => …)}\`, or \`${prop}?.()\` in a call.`,
    );
  }
}

const keyOf = ({ propertyName, name, dotDotDotToken }: BindingElement): string | undefined => {
  const key = propertyName ?? name;
  return dotDotDotToken === undefined && key !== undefined && (isIdentifier(key) || isStringLiteral(key)) ? key.text : undefined;
};

export const isWrittenIn = (work: Work, opening: JsxTagged): boolean => work.components.some(({ fn }) => placeOf(work, fn)?.written.has(opening.getStart()) === true);

// The browser calls what this tag gives as the prop. Where nothing moves in a use, what the build made stays.
export const isGotIn = (work: Work, opening: JsxTagged, prop: string): boolean =>
  factOf(work, opening)?.always.includes(prop) === true || work.components.some(({ fn }) => placeOf(work, fn)?.gets.has(`${opening.getStart()} ${prop}`) === true);

// Whether the component of this tag calls in the browser what the attribute gives, in this use.
export function isCalledBy(work: Work, attribute: JsxAttribute): boolean {
  const opening = attribute.parent.parent as JsxTagged;
  const name = jsxAttributeName(attribute);
  const fact = factOf(work, opening);
  return [...(fact?.handlers ?? []), ...(fact?.calls ?? [])].includes(name) && !isWrittenIn(work, opening) && isGotIn(work, opening, name);
}

// The function that an attribute may give, where the component it stands on takes one under that name.
export function givenIn(work: Work, attribute: JsxAttribute): HandlerSource {
  const name = jsxAttributeName(attribute);
  if (isWrittenIn(work, attribute.parent.parent as JsxTagged) || isHandlerName(name) || factOf(work, attribute.parent.parent as JsxTagged)?.handlers.includes(name) !== true || !isGotIn(work, attribute.parent.parent as JsxTagged, name)) return handlerIn(attribute, work.functions);
  const found = functionIn(attributeValue(attribute), work.functions);
  const made = found.rest.filter((node) => work.callable.has(node.getStart()));
  return made.length === 0 ? found : { ...found, written: true, functions: [...found.functions, ...made], rest: found.rest.filter((node) => !made.includes(node)) };
}

// A function under another name than `on*`, given to a component that calls it in the browser. The build calls it too.
export function isCalled(work: Work, attribute: JsxAttribute): boolean {
  const name = jsxAttributeName(attribute);
  const opening = attribute.parent.parent as JsxTagged;
  return !isHandlerName(name) && factOf(work, opening)?.handlers.includes(name) === true && !isWrittenIn(work, opening);
}

function readsValue(attribute: JsxAttribute): boolean {
  const value = attributeValue(attribute);
  const inner = value === undefined ? undefined : unwrapAll(value);
  return inner !== undefined && ((isIdentifier(inner) && inner.text !== "undefined") || isPropertyAccessExpression(inner));
}

export function isGiven(work: Work, component: ComponentWork, attribute: JsxAttribute): boolean {
  if (isHostElement(work.tags, attribute.parent.parent as JsxTagged)) return false;
  const { written, props, isValue } = givenIn(work, attribute);
  const followed = givenTo(work, component.fn);
  if (written || props.some((prop) => followed?.get(prop)?.handler === true)) return true;
  if (!isHandlerName(jsxAttributeName(attribute))) return !isWrittenIn(work, attribute.parent.parent as JsxTagged) && props.length === 0 && readsValue(attribute) && isGotIn(work, attribute.parent.parent as JsxTagged, jsxAttributeName(attribute)) && factOf(work, attribute.parent.parent as JsxTagged)?.handlers.includes(jsxAttributeName(attribute)) === true;
  return !isValue && props.length > 0 && propAt(attributeValue(attribute)) === undefined && props.every((prop) => followed?.get(prop) === undefined);
}

export function readLiveProps(work: Work): void {
  if (work.input.part === undefined) {
    for (const { fn } of work.components) for (const prop of new Set([...handlersOf(work, fn), ...splitFollowed(givenTo(work, fn)).handlers])) refuseDefault(work, fn, prop);
    for (const component of liveComponents(work)) readTaken(work, component);
  }
  const inRow = work.input.part !== undefined;
  for (const component of inRow ? liveComponents(work).filter(({ fn }) => isStarted(work, fn)) : work.components) attempt(() => {
    const [what, whole] = inRow ? ["prop", "a component that a client-list row starts"] : ["live prop", "a component with a live prop"];
    const reached = givenTo(work, component.fn);
    // A parent sends the props by their place, so one that this form is never given keeps its place.
    const props = inRow ? propsRead(work, component.fn) : splitFollowed(reached).live.length === 0 ? [] : splitFollowed(givenByAny(work, component.fn)).live;
    if (props.length === 0) return;
    const parameter = component.fn.parameters[0];
    const pattern = parameter?.name;
    if (parameter === undefined || pattern === undefined) {
      if (!inRow) for (const _ of props) component.receives.push({ state: undefined, fallback: undefined, reads: [] });
      return;
    }
    if (parameter.initializer !== undefined) {
      failNames([component], parameter);
      refuse(work, parameter.initializer, `A default for the whole props of ${whole}${passedTo(work, component.fn)}`, "The props come from the parent one by one, so there is never no object.", `Give each prop its own default: \`({ ${props.join(" = …, ")} = … })\`.`);
    }
    for (const name of props) {
      if (!inRow && reached?.has(name) !== true) {
        component.receives.push({ state: undefined, fallback: undefined, reads: [] });
        continue;
      }
      const given = passedTo(work, component.fn, name);
      const rest = isObjectBindingPattern(pattern) ? pattern.elements.find(({ dotDotDotToken }) => dotDotDotToken !== undefined) : undefined;
      const element = isObjectBindingPattern(pattern) ? pattern.elements.find((entry) => keyOf(entry) === name) : undefined;
      const base = isIdentifier(pattern) ? pattern.text : element === undefined && rest?.name !== undefined && isIdentifier(rest.name) ? rest.name.text : undefined;
      const still = reached?.get(name)?.echo === true && work.crowded.has(component.fn.getStart()) ? component.receives.find(({ kept }) => kept === true)?.state : undefined;
      const state: StateVariable = {
        name: base === undefined ? name : `${base}.${name}`,
        origin: "live",
        bit: still?.bit ?? bitsOf(component),
        declaration: rangeOf(parameter),
        initialiser: { start: parameter.end, end: parameter.end },
        capture: undefined,
        ...(reached?.get(name)?.settled === true && { settled: true }),
        ...(reached?.get(name)?.moves === true && { called: true }),
      };
      const held = { ...(reached?.get(name)?.echo === true && { kept: true as const }), ...(reached?.get(name)?.text === true && { text: partsOf(name)[0] as "class" | "style" }), ...(hasSpare(component, name) && { spare: true as const }) };
      if (base !== undefined) {
        state.local = `$l_${name.replace(/[^\w$]/g, "_")}`;
        component.receives.push({ state, prop: name, ...held, fallback: undefined, reads: [] });
        component.states.push(state);
        continue;
      }
      if (!isObjectBindingPattern(pattern)) continue;
      if (element === undefined) {
        component.receives.push({ state: undefined, fallback: undefined, reads: [] });
        continue;
      }
      if (element.name === undefined || !isIdentifier(element.name)) {
        failNames([component], element);
        reportForm(work, element, `A pattern in place of the name of the ${what} \`${name}\`${given}`, "The parent replaces the whole value, and names taken out of it would keep the first one.", `Take the prop by its name, \`({ ${name} })\`, and read \`${name}.field\` where it is needed.`);
        continue;
      }
      if (element.initializer !== undefined && state.called !== true && !isLiteralInitialiser(element.initializer)) {
        failNames([component], element);
        reportForm(
          work,
          element.initializer,
          `A default of the ${what} \`${name}\` that is not a literal${given}`,
          "The browser applies the default too, and it can only write what the source spells out.",
          `Take \`${name}\` with no default and use \`${name} ?? ${element.initializer.getText()}\` in \`$derived\` or in the JSX.`,
        );
        continue;
      }
      state.name = (element.name as { text: string }).text;
      state.declaration = rangeOf(element);
      component.states.push(state);
      component.receives.push({ state, prop: name, ...held, fallback: element.initializer === undefined ? undefined : rangeOf(element.initializer), reads: [] });
      component.syntax.own.set(element.getStart(), { kind: "state", state });
    }
  });
}

export function resolveProps(work: Work, names: Map<Node, NameInfo>): void {
  for (const component of liveComponents(work)) {
    const parameter = component.fn.parameters[0];
    if (parameter === undefined) continue;
    const rest = isObjectBindingPattern(parameter.name) ? parameter.name.elements.find(({ dotDotDotToken }) => dotDotDotToken !== undefined) : undefined;
    const object = rest ?? parameter;
    const name = object.name;
    const base = name !== undefined && isIdentifier(name) ? name.text : undefined;
    const followed = givenTo(work, component.fn);
    const isHeld = component.receives.some(({ state }) => state?.local !== undefined) || component.takes.some(({ prop }) => followed?.get(prop)?.handler === true && elementFor(component.fn, prop) === undefined);
    ownNodes(component.fn, guarded((node) => {
      const info = names.get(node);
      if (info?.own?.kind === "state" && info.own.state.called === true) {
        const { state } = info.own;
        const taken = component.takes.find(({ prop }) => prop === component.receives.find((entry) => entry.state === state)?.prop);
        if (taken !== undefined) noteTaken(work, taken, node, node);
        return undefined;
      }
      if (info?.own?.kind === "given") {
        noteTaken(work, info.own.taken, node, node);
        return undefined;
      }
      if (base === undefined || info?.declaration?.start !== object.getStart() || node === object.name) return undefined;
      const { parent } = node;
      let whole: Node = parent;
      while (isWrapper(whole)) whole = whole.parent;
      if (work.input.part === undefined && isJsxSpreadAttribute(whole)) return undefined;
      if (!isPropertyAccessExpression(parent) || parent.expression !== node) {
        const read = isElementAccessExpression(parent) && parent.expression === node && isStringLiteral(parent.argumentExpression) ? parent.argumentExpression.text : undefined;
        if (!isHeld || (read !== undefined && followed?.has(read) !== true)) return undefined;
        const prop = [...component.receives.flatMap(({ prop }) => prop ?? []), ...component.takes.map(({ prop }) => prop)].find((name) => /^[\w$]+$/.test(name));
        refuse(work, node, `A use of \`${base}\` other than \`${base}.name\`${work.input.part === undefined ? ` and \`{...${base}}\` in a component with a live prop or a handler` : " in a component that a client-list row starts"}${passedTo(work, component.fn)}`, "The page follows the props one by one, and a copy of the object would keep the first values.", `Name the props that are needed: \`${base}.${prop ?? "name"}\`, or \`({ ${prop ?? "name"} })\` in the parameter.${work.input.part === undefined ? ` A component that passes on whatever it is given does so in JSX: \`<Part {...${base}} />\`.` : ""}`);
      }
      const taken = component.takes.find(({ prop }) => prop === parent.name.text);
      if (taken !== undefined) {
        const moving = component.states.find((found) => found.called === true && found.name === `${base}.${taken.prop}`);
        names.set(node, { ...info, class: "own", own: moving === undefined ? { kind: "given", taken } : { kind: "state", state: moving } });
        noteTaken(work, taken, parent, node);
        return undefined;
      }
      const state = component.states.find((found) => isLive(found) && found.name === `${base}.${parent.name.text}`);
      if (state === undefined) return undefined;
      names.set(node, { ...info, class: "own", own: { kind: "state", state } });
      component.receives.find((entry) => entry.state === state)?.reads.push(rangeOf(parent));
      return undefined;
    }));
  }
}

function noteTaken(work: Work, taken: TakenWork, read: Node, id: Node): void {
  if (isBindingElement(id.parent)) return;
  const assignment = assignmentOf(read);
  if (assignment !== undefined) {
    refuse(work, assignment, `An assignment to the handler \`${taken.prop}\``, "The handler belongs to the parent, which gives it once.", `Choose at the call instead: keep the choice in a \`$state\`, and write \`onClick={() => (own ? … : ${taken.prop}?.())}\`.`);
  }
  taken.reads.push({ range: rangeOf(read), shorthand: isShorthandRead(read) });
}

export function checkLiveProps(work: Work, names: Names): void {
  for (const component of liveComponents(work)) {
    ownNodes(component.fn, (node) => {
      const own = names.get(node)?.own;
      if (own?.kind !== "state" || !isLive(own.state)) return undefined;
      const assignment = assignmentOf(accessOf(node, own.state));
      if (assignment !== undefined) reportAt(work, ss1141, assignment, own.state.name);
      return undefined;
    });
  }
}

export interface PassSyntax {
  hidden: number | undefined;
  attributes: readonly (JsxAttribute | StateVariable | undefined)[];
  mixes?: readonly (Mix | undefined)[] | undefined;
  reads?: number;
}

export const isState = (entry: JsxAttribute | StateVariable | undefined): entry is StateVariable => entry !== undefined && "bit" in entry;

// The state of the attributes that a given element has of its own, by their names, where a `<Slot>` writes it.
export function ownOf(component: ComponentWork, opening: JsxTagged): HeldProps | undefined {
  const value = slotUses.get(opening)?.value;
  const spread = value === undefined ? undefined : opening.attributes.properties.find((one) => isJsxSpreadAttribute(one) && one.expression === value);
  return spread === undefined ? undefined : heldBy(component, spread);
}

// What the build reads for a live prop that a spread of the props holds.
export function readOfHeld(component: ComponentWork, { base, spread }: HeldProps, state: StateVariable, name: string): { prop: string; text: string } {
  const prop = component.receives.find((entry) => entry.state === state)?.prop ?? name;
  const text = /^[A-Za-z_$][\w$]*$/.test(prop) ? `${base}.${prop}` : `${base}[${JSON.stringify(prop)}]`;
  const [own, ...way] = partsOf(prop);
  const element = way.length === 1 ? localOf(component, base, way[0] as string) : undefined;
  if (element === undefined) return { prop, text };
  const spare = spareAt.get(spread.expression)?.filter(isJsxAttribute).find((attribute) => jsxAttributeName(attribute) === own);
  return { prop, text: `$mine(${element}, ${JSON.stringify(own)}${spare === undefined ? "" : `, ${literalText(spare)}`}) ?? ${text}` };
}

function hasSpare({ fn }: ComponentWork, prop: string): boolean {
  const [own, ...way] = partsOf(prop);
  return spares.get(fn)?.get(way.join("/"))?.some((attributes) => attributes.filter(isJsxAttribute).some((attribute) => jsxAttributeName(attribute) === own)) === true;
}

// How the component calls a prop that its rest does not hold.
function localOf(component: ComponentWork, base: string, prop: string): string | undefined {
  const pattern = component.fn.parameters[0]?.name;
  if (pattern === undefined || !isObjectBindingPattern(pattern)) return `${base}.${prop}`;
  const name = pattern.elements.find((entry) => keyOf(entry) === prop)?.name;
  return name !== undefined && isIdentifier(name) ? name.text : undefined;
}

export const mixOf = (component: ComponentWork, own: HeldProps, name: string, value?: string): Mix | undefined => {
  const state = own.states.get(name);
  if (state === undefined) return undefined;
  const join = name === "class" ? " " : name === "style" ? ";" : undefined;
  const { text } = readOfHeld(component, own, state, name);
  // One value is kept for each prop, so two elements after `??` that stand together have to agree.
  const others = [...component.bindings.map(({ mix }) => mix), ...component.syntax.passes.flatMap(({ pass }) => pass.mixes ?? [])];
  if (others.some((mix) => mix !== undefined && mix.own === state.local && mix.text !== text)) return undefined;
  return { own: state.local as string, text, ...(join !== undefined && { join }), ...(value !== undefined && { value }) };
};

export interface HeldProps {
  spread: JsxSpreadAttribute;
  base: string;
  // By the name that the spread gives them.
  states: ReadonlyMap<string, StateVariable>;
  handlers: readonly string[];
  rename: Renaming | undefined;
}

export function heldBy(component: ComponentWork, spread: Node): HeldProps | undefined {
  const base = isJsxSpreadAttribute(spread) ? propsBase(spread.expression) : undefined;
  if (base === undefined || !isJsxSpreadAttribute(spread) || base.of !== component.fn) return undefined;
  const { rename } = base;
  const handed = (prop: string): string[] => {
    const name = base.except.includes(prop) ? undefined : renamed(prop, rename);
    return name === undefined ? [] : [name];
  };
  const states = component.receives.flatMap(({ prop, state }) => (prop === undefined || state === undefined ? [] : handed(prop).map((name) => [name, state] as const)));
  const handlers = component.takes.flatMap(({ prop }) => handed(prop));
  return { spread, base: base.name, states: new Map(states), handlers, rename };
}

export function refuseUnknownTag(work: Work, at: Node, opening: JsxTagged, what: "A handler passed to" | "State passed to"): never {
  const tag = jsxTagName(opening);
  const slot = slotUses.get(opening);
  const imported = importedAs(work.input.tree, tag);
  // What is wrong with its `of` has been said.
  if (isFailedTag(work, opening) || (slot === undefined && imported?.specifier === "statosphere" && imported.name === "Slot")) return leave();
  if (slot !== undefined && slot.prop === undefined) {
    return refuse(
      work,
      at,
      `${what} a \`<Slot>\` whose \`of\` is an element written there`,
      "`<Slot>` adds to an element that a use of the component gives in a prop. This one is known here, so it takes what it needs itself.",
      `Write the element in place of \`<Slot>\`: \`<${slot.value.getText()} ${at.getText()} … />\`.`,
    );
  }
  return refuse(
    work,
    at,
    `${what} \`<${tag}>\`, a tag whose component the compiler cannot find,`,
    "The script of the component has to take what follows state, so the compiler has to know which component it is. It follows a name to a function in this module or an imported one, and no further.",
    `Declare the component as a function, \`export function ${tag.split(".").at(-1)}(…) { … }\`, import it by that name, and use it with no object, \`const\` or function call between.`,
  );
}

export function passOf(work: Work, component: ComponentWork, opening: JsxTagged, reads: (attribute: JsxAttribute) => boolean, inRow = false): PassSyntax | undefined {
  const attributes = opening.attributes.properties.filter(isJsxAttribute);
  const fact = factOf(work, opening);
  // No use that passes state gives `<Slot>` a component that does not follow it.
  const isRead = (attribute: JsxAttribute): boolean => reads(attribute) && !(slotUses.has(opening) && (jsxAttributeName(attribute) === "use" || fact?.live.includes(jsxAttributeName(attribute)) === false));
  const reading = attributes.filter(isRead);
  const spreads = opening.attributes.properties.filter(isJsxSpreadAttribute);
  const all = spreads.flatMap((spread) => heldBy(component, spread) ?? []);
  // A tag without a fact takes no state from any use, so what is only kept beside state may go to it.
  const held = all.find((found) => (fact === undefined ? [...found.states.values()].some((state) => !isKept(component, state)) : found.states.size > 0));
  const own = ownOf(component, opening);
  const others = all.filter(({ spread }) => slotUses.get(opening)?.value !== spread.expression);
  const first = reading[0] ?? held?.spread;
  if (first === undefined) return undefined;
  const tag = jsxTagName(opening);
  const fixed = reading.find((attribute) => ["key", "load"].includes(jsxAttributeName(attribute)));
  if (fixed !== undefined) {
    component.syntax.failed.add(fixed);
    refuseBuildAttribute(work, fixed);
  }
  if (fact === undefined) return refuseUnknownTag(work, first, opening, "State passed to");
  const other = spreads.find((spread) => propsBase(spread.expression) === undefined || (spreads.length > 1 && spreads.every(({ expression }) => !groups.has(expression))));
  if (other !== undefined) {
    refuse(
      work,
      other,
      "A spread beside a prop that follows state",
      "Only the build knows the names in the object, so the browser could not tell which value wins.",
      `Write out what \`${other.getText()}\` holds as attributes of \`<${tag}>\`. The component's own props, \`{...props}\` or \`{...rest}\`, are the one spread that is compiled here.`,
    );
  }
  for (const attribute of reading) {
    const name = jsxAttributeName(attribute);
    const given = givenIn(work, attribute);
    if (isCalled(work, attribute) && !given.written && !given.props.some((prop) => givenTo(work, component.fn)?.get(prop)?.handler === true)) {
      refuse(
        work,
        attribute,
        `State that is no function, passed as \`${name}\` to \`<${tag}>\`, which another use gives a function,`,
        "The browser gets a function and a value by different ways, and what follows state here has to be one of the two in the whole site.",
        `Give a function here too: \`${name}={() => ${attributeValue(attribute)?.getText() ?? ""}}\`.`,
      );
    }
    if (!fact.live.includes(name)) {
      if (isRefusedIn(work, attribute)) return leave();
      const value = attribute.initializer?.getText() ?? "";
      const local = name.replace(/\W+(\w)/g, (_, letter: string) => letter.toUpperCase());
      refuse(
        work,
        attribute,
        `State that reaches the prop \`${name}\` of \`<${tag}>\` by a way the compiler does not follow`,
        "It follows a value from `$state`, `$derived`, a resource, a store, a live context or a live prop, by the name it has in this component.",
        isHandlerName(name) ? `Write a function in place, which calls it when the event comes: \`${name}={() => ${value.replace(/^\{|\}$/g, "")}?.()}\`.` : `Name the value first, \`const ${local} = $derived(${value.replace(/^\{|\}$/g, "")});\`, and pass \`${name}={${local}}\`.`,
      );
    }
  }
  return {
    hidden: component.syntax.hiding.has(opening) ? fact.live.indexOf("hidden") : undefined,
    attributes: fact.live.map((name) => {
      const written = attributes.find((attribute) => jsxAttributeName(attribute) === name);
      if (written !== undefined) checkBefore(work, component, written, spreads.filter((spread) => {
        if (inRow || spread.getStart() < written.getStart() || !mayWithhold(component, spread, name)) return true;
        component.withheld.push({ at: spread.getStart(), name });
        return false;
      }));
      const value = written === undefined ? undefined : attributeValue(written);
      if (value !== undefined && !isStringLiteral(value) && fact.runs.some(([prop]) => prop === name)) component.syntax.passed.set(value, `prop \`${name}\` of \`<${tag}>\``);
      return written ?? others.map(({ states }) => states.get(name)).find((state) => state !== undefined) ?? own?.states.get(name);
    }),
    mixes: own === undefined ? undefined : fact.live.map((name) => {
      const isBoth = attributes.some((attribute) => jsxAttributeName(attribute) === name) || others.some(({ states }) => states.has(name));
      const mix = isBoth ? mixOf(component, own, name) : undefined;
      if (isBoth && mix === undefined && (reading.some((attribute) => jsxAttributeName(attribute) === name) || others.some(({ states }) => states.has(name)))) component.unmixed.push({ at: opening.getStart(), name });
      return mix;
    }),
    reads: own === undefined ? 0 : fact.live.reduce((mask, name) => mask | (1 << (own.states.get(name)?.bit ?? 31)), 0) & ~(1 << 31),
  };
}

// What a prop or a field of the type `unknown` holds is known only where it is given.
export function checkPassed(work: Work, types: ReadonlyMap<Node, Type>, names: Names): void {
  const { queries, session } = work.input;
  const found = liveComponents(work).flatMap(({ syntax }) => [...syntax.passed].flatMap(([node, to]) => {
    const type = types.get(node);
    return type === undefined || queries.serialisable(type, true) === "yes" || (queries.open(type, true) && isPassedOn(names, node)) ? [] : [{ node, to, type }];
  }));
  if (found.length === 0) return;
  const declared = session.declared(found.map(({ node }) => node as Expression));
  queries.prime(declared.filter((one) => one !== undefined));
  found.forEach(({ node, to, type }, index) => {
    const place = declared[index];
    if (place !== undefined && (queries.open(place) || isGeneric(work, node))) reportAt(work, ss1131, node, to, session.typeToString(type), "", undefined, undefined, undefined, true);
  });
}

// Whether each use fills the type of the prop that this value is given for.
export function isGeneric(work: Work, value: Node): boolean {
  let node = value.parent;
  while (isWrapper(node)) node = node.parent;
  const attribute = node.parent;
  return isJsxExpression(node) && isJsxAttribute(attribute) && factOf(work, attribute.parent.parent as JsxTagged)?.generics.includes(jsxAttributeName(attribute)) === true;
}

// A live prop or a field that is passed on as it is was judged where it was given.
export function isPassedOn(names: Names, node: Node): boolean {
  const inner = unwrap(node);
  const own = names.get(isPropertyAccessExpression(inner) ? inner.expression : inner)?.own;
  return own?.kind === "state" && (own.state.origin === "live" || own.state.origin === "context");
}

// Whether the props hold this name only because a part below follows it: no use gives it state here.
export const isKept = ({ receives }: ComponentWork, state: StateVariable | undefined): boolean => state !== undefined && receives.some((one) => one.state === state && one.kept === true);

// No use gives this name state or a handler in the spread, so the build alone can find it there.
function mayWithhold(component: ComponentWork, spread: JsxSpreadAttribute, name: string): boolean {
  const base = propsBase(spread.expression);
  const held = heldBy(component, spread);
  return base !== undefined && base.rename?.from === undefined && base.rename?.to === undefined && held !== undefined && (!held.states.has(name) || isKept(component, held.states.get(name))) && !held.handlers.includes(name);
}

// A spread of the props wins over what is written before it, and only the build knows what it holds.
export function checkBefore(work: Work, component: ComponentWork, attribute: JsxAttribute, spreads: readonly JsxSpreadAttribute[]): void {
  const later = spreads.find((spread) => spread.getStart() > attribute.getStart() && slotUses.get(spread.parent.parent)?.value !== spread.expression && propsBase(spread.expression)?.except.includes(jsxAttributeName(attribute)) !== true);
  if (later !== undefined) {
    refuse(
      work,
      attribute,
      `\`${jsxAttributeName(attribute)}\`, written before a spread that could replace it${passedTo(work, component.fn, jsxAttributeName(attribute)) || ","}`,
      "Only the build knows whether the object holds a prop of the same name.",
      `Write it after the spread: \`${later.getText()}${calledTags.has(attribute.parent.parent) ? "," : ""} ${attribute.getText()}\`.`,
    );
  }
}

export function keepLiveProps(work: Work, names: Names): void {
  if (work.input.part !== undefined) return;
  for (const component of liveComponents(work)) {
    for (const opening of jsxOpenings(component.fn)) if (!isHostElement(work.tags, opening) && factOf(work, opening)?.late === true) component.fed.push(opening.getStart());
    const live = component.states.filter(isLive);
    if (live.length === 0) continue;
    // With no bit to spare, what fills rows or controls at the start marks props too.
    const others = ownBitOf(component) === 0 ? -1 : ~live.reduce((all, { bit }) => all | (1 << bit), 0);
    const isInBranch = (from: Node): boolean => {
      for (let outer: Node = from.parent; outer !== component.fn; outer = outer.parent) {
        if (component.syntax.bindings.some(({ expression, branch, reads }) => expression === outer && branch !== undefined && (reads & others) !== 0)) return true;
      }
      return false;
    };
    const loose = new Set([...component.syntax.bindingFor].flatMap(([binding, { expression }]) => (isLoose(binding) ? [expression] : [])));
    const early = (id: Node): boolean => {
      const region = regionOf(component, id);
      if (region.kind !== "jsx") return isClientCode(region);
      if (loose.has(region.expression)) return false;
      if (isInBranch(region.expression)) return true;
      const found = bindingAt(component, region.expression, id);
      return found !== undefined && (found.list !== undefined || found.clientList !== undefined || found.inRow !== undefined || found.control === true || (found.reads & others) !== 0);
    };
    // With no code of its own that runs, a function is called only from what a delivery writes, when the props have come.
    const quiet = component.derived.length + component.lists.length + component.projections.length + component.handlers.length + component.effects.length + component.clients.length + component.resources.length + component.refs.length + component.channels.length + component.gives.length === 0 && live.length === component.states.length;
    const isAwaited = (id: Node): boolean => quiet && component.syntax.bodyFunctions.some(({ client, statement }) => client && contains(statement, id));
    let kept = 0;
    ownNodes(component.fn, (node) => {
      const own = names.get(node)?.own;
      if (own === undefined || !early(node) || isAwaited(node)) return undefined;
      if (own.kind === "state") kept |= 1 << own.state.bit;
      if (own.kind === "derived") kept |= own.derived.mask;
      if (own.kind === "function") kept |= own.fn.reads;
      return undefined;
    });
    for (const derived of component.derived) if (isComputedConstant(work, component, derived)) kept |= derived.mask;
    for (const { state, spare } of component.receives) if (spare === true && state !== undefined) kept |= 1 << state.bit;
    let absent = 0;
    for (const [binding, { control, expression }] of component.syntax.bindingFor) {
      if (binding.mix !== undefined && ((binding.mask & others) !== 0 || isInBranch(expression))) kept |= binding.mask;
      if (isLoose(binding)) absent |= binding.mask;
      else if (control === true) kept |= binding.mask;
      else if (binding.held !== undefined && ((binding.mask & others) !== 0 || isInBranch(expression))) kept |= binding.mask;
    }
    for (const state of live) {
      const bit = 1 << state.bit;
      if (state.called === true || ((kept | absent) & bit) === 0) continue;
      if ((kept & bit) === 0 && !isReadElsewhere(component, names, state)) state.absent = true;
      const at = nameOf(component, names, state);
      if (at === undefined) continue;
      state.initialiser = rangeOf(at);
      component.syntax.initials.set(state, at);
    }
  }
}

const isLoose = (binding: Binding): boolean => binding.target.kind === "property" && binding.target.optional === true && binding.held === undefined;

// Code beside the control may tell `undefined` from the `null` that stands for it in the page.
function isReadElsewhere(component: ComponentWork, names: Names, state: StateVariable): boolean {
  const loose = [...component.syntax.bindingFor].flatMap(([binding, { control, value, expression }]) => (control === true && isLoose(binding) ? [value ?? expression] : []));
  let found = false;
  ownNodes(component.fn, (node) => {
    const own = names.get(node)?.own;
    if (own?.kind === "state" && own.state === state && !contains(component.fn.parameters[0] as Node, node)) found ||= !loose.some((place) => contains(place, node));
    return undefined;
  });
  return found;
}

function nameOf(component: ComponentWork, names: Names, state: StateVariable): Node | undefined {
  let found: Node | undefined;
  if (state.local === undefined) {
    walk(component.fn.parameters[0] as Node, (node) => {
      if (isBindingElement(node) && node.getStart() === state.declaration.start) found = node.name;
      return undefined;
    });
    return found;
  }
  ownNodes(component.fn, (node) => {
    const own = names.get(node)?.own;
    if (found === undefined && own?.kind === "state" && own.state === state) found = node.parent;
    return undefined;
  });
  if (found !== undefined) return found;
  for (const [{ held, mix }, { value, element }] of component.syntax.bindingFor) {
    if (held !== undefined && held.local === state.local) return value;
    if (mix?.own === state.local) return ownOf(component, openingOf(element as JsxElement | JsxSelfClosingElement))?.spread.expression;
  }
  return undefined;
}

// The form has nothing that the browser runs. Another form of the same component may.
function isIdle({ core, rootless, bindings, handlers, conditionals, projections, lists, effects, clients, resources, refs, channels, gives, syntax }: ComponentWork): boolean {
  const live = [bindings, handlers, conditionals, projections, lists, effects, clients, resources, gives, syntax.gives];
  return core?.live !== true && (!rootless || syntax.apart) && live.every(({ length }) => length === 0) && refs.every(({ reads }) => reads.length === 0) && channels.every(({ kind }) => kind !== "provider");
}

export function setPassive(work: Work): void {
  for (const component of liveComponents(work)) {
    component.inRows = (keepsInstance(component.fn) || component.channels.length > 0) && rowRoot(component.fn) !== undefined && !readsBuiltContext(work, component.fn);
    const { receives, takes, states, handlers, effects, clients, refs, resources, channels } = component;
    component.ends = component.place?.rowed === true && effects.length + resources.length + channels.length > 0;
    for (const list of work.input.part === undefined ? listsIn(component) : []) {
      const { marker } = list;
      list.keeps = list.lists.length > 0 || component.gives.some((given) => given.list === marker) || handlers.some((handler) => handler.list === marker && !handler.delegated);
    }
    const starts = component.starts.reduce((all, { bit }) => all | (1 << bit), 0);
    for (const channel of channels) {
      const given = component.syntax.provided.filter(({ field }) => channel.fields.includes(field));
      const mask = channel.fields.reduce((all, field) => all | field.mask, 0);
      channel.first = channel.kind === "provider" && channel.followed !== undefined && mask !== 0 && (mask & ~starts) === 0 && given.every(({ value }) => !keepsFunction(work, value));
    }
    const isAlone = (state: StateVariable): boolean => {
      const initial = component.syntax.initials.get(state);
      return initial !== undefined && isStill(initial.parent);
    };
    const isFirst = (state: StateVariable): boolean => component.starts.includes(state) && (isAlone(state) || channels.some(({ first, fields }) => first === true && fields.some(({ mask }) => (mask & (1 << state.bit)) !== 0)));
    const follows = channels.filter(({ followed }) => followed !== undefined);
    component.idle = component.chosen && isIdle(component);
    if (component.idle) component.rootless = false;
    // What it writes is called only where a use of it passes something.
    const isOptional = placeOf(work, component.fn)?.gives === false;
    const rests = !component.idle && (receives.length + takes.length + follows.length > 0 || (component.chosen && component.core?.live === true)) && states.every((state) => isLive(state) || isFirst(state) || follows.some(({ fields }) => fields.some((field) => field.state === state))) && follows.length === channels.length && handlers.every(({ source, idle }) => source.kind === "given" || idle === true) && component.syntax.gives.every(({ attribute }) => (isOptional && !isHandlerName(jsxAttributeName(attribute))) || !handlerIn(attribute, work.functions).written) && [effects, clients, resources].every(({ length }) => length === 0) && refs.every(({ reads }) => reads.length === 0) && listsIn(component).every(({ parts }) => parts.every(({ instance, hears }) => !instance && !hears));
    const holds = component.syntax.provided.some(({ value }) => keepsFunction(work, value) && !(isOptional && isFunctionLike(unwrap(value))));
    component.passive = rests && !holds;
    component.holding = rests && holds && channels.every(({ kind }) => kind === "provider") && component.conditionals.length + component.projections.length + component.lists.length === 0;
    // With a second source, an instance may run although the provider around it follows nothing.
    if (!component.passive || receives.length + takes.length > 0 || follows.filter(({ kind }) => kind === "context").length > 1) continue;
    component.captures = component.captures.filter(({ slot, scope }) => scope !== "instance" || !channels.some(({ capture }) => capture === slot));
    for (const channel of channels) channel.capture = undefined;
  }
}
