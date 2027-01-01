import ss1131 from "../diagnostics/ss1131.ts";
import ss1300 from "../diagnostics/ss1300.ts";
import { chosenIn, severalAt } from "./shapes.ts";
import type { Diagnostic } from "../diagnostics/index.ts";
import ss1301 from "../diagnostics/ss1301.ts";
import ss1310, { type RowProblem } from "../diagnostics/ss1310.ts";
import { decodeReferences, voidElements } from "../html-tables.ts";
import {
  slotUses,
  type ArrowFunction,
  attributeValue,
  type CallExpression,
  type ComponentFunction,
  declarationAround,
  declaredAs,
  declaredNames,
  findJsxAttribute,
  type FunctionExpression,
  functionIn,
  type Identifier,
  identifiersIn,
  importedAs,
  providedContext,
  isArrowFunction,
  isBindingElement,
  isBlock,
  isBinaryExpression,
  isCallExpression,
  isElementAccessExpression,
  isFunctionDeclaration,
  isFunctionExpression,
  isHandlerProp,
  isIdentifier,
  isJsxElement,
  isJsxAttribute,
  isJsxElementLike,
  isJsxExpression,
  isJsxFragment,
  isJsxSelfClosingElement,
  isJsxSpreadAttribute,
  isLiteralInitialiser,
  isMapCallback,
  isObjectBindingPattern,
  isParameterDeclaration,
  isPlacedFunction,
  isPropertyAccessExpression,
  isReturnStatement,
  isStringLiteral,
  isWrapper,
  type JsxAttribute,
  jsxAttributeName,
  type JsxExpression,
  type JsxSpreadAttribute,
  type JsxTagged,
  jsxTagName,
  mapCallbackOf,
  type Node,
  type ObjectBindingPattern,
  propsBase,
  readsThis,
  sidesOf,
  significant,
  SyntaxKind,
  unwrap,
  unwrapAll,
  walk,
} from "../ts/nodes.ts";
import { madeInRows } from "../ts/calls.ts";
import type { Type } from "../ts/queries.ts";
import { type BranchForm, branchForm, type SideElement, type Test, testOf } from "./branches.ts";
import { accessedFrom, awaitIn, chainOf, type FieldRead, type Names, reportCaptureAssigned } from "./captures.ts";
import { assignmentOf, changesState, givenMask, holdsJsx, hostOf, readMask, readsRow } from "./classify.ts";
import { isFunctionLike } from "./components.ts";
import { attempt, type BindingSyntax, type ComponentWork, contains, type HostElement, leave, type PartWork, rangeOf, refuse, reportAt, reportForm, rootedComponents, type Work } from "./index.ts";
import { isFailedTag } from "./failed.ts";
import { innerLoop, isHtml, placeOf } from "./markers.ts";
import type { ComponentFact } from "./facts.ts";
import { factOf } from "./load.ts";
import type { Binding, ClientList, Conditional, DerivedConstant, MarkedElement, RowParameter } from "./model.ts";
import { heldBy, isCalled, isGiven, isState, passOf } from "./live-props.ts";
import { elementOfComponent, isWholeFact, onlyRow, readPart } from "./parts.ts";
import { isWholeUse } from "./rows.ts";
import { memberOf } from "./resource.ts";
import { reportMutating } from "./state.ts";
import { hostNames, isHostElement } from "./tags.ts";

export const links: ReadonlySet<string> = new Set(["filter", "toSorted", "toReversed", "slice"]);
const mutating: ReadonlySet<string> = new Set(["sort", "reverse"]);

export interface ListForm {
  site: CallExpression;
  list: Node;
  source: Node;
  row: SideElement;
}

export interface ClientListWork extends ClientList {
  elements: MarkedElement[];
  bindings: Binding[];
  conditionals: Conditional[];
  parts: PartWork[];
  lists: ClientListWork[];
  shapes: ClientListWork[];
}

export const plainList = { each: "one", lists: [], shapes: [], choice: undefined, keeps: false, ends: false, ids: false, places: false } satisfies Partial<ClientListWork>;

export interface ClientListForm {
  site: CallExpression | undefined;
  row: SideElement;
  model: ClientListWork;
  // The row it stands in, of another list.
  outer?: ClientListForm;
}

type Root = { kind: "source"; node: Node } | { kind: "state" | "reported" } | undefined;

function readsState(component: ComponentWork, names: Names, node: Node): boolean {
  return readMask(component, names, node) !== 0;
}

function chainRoot(component: ComponentWork, names: Names, node: Node, work?: Work): Root {
  let base = node;
  while (isPropertyAccessExpression(base)) base = unwrapAll(base.expression);
  if (!isIdentifier(base)) return undefined;
  const name = names.get(base);
  if (name?.own?.kind === "state") return (memberOf(component, name.own.state)?.member ?? "value") === "value" ? { kind: "state" } : undefined;
  if (name?.own?.kind === "derived") {
    const { derived } = name.own;
    if (derived.mask === 0) return { kind: "source", node };
    const argument = component.syntax.derivedCalls.get(derived)?.arguments[0];
    const root = argument === undefined ? undefined : rootOf(component, names, argument, work);
    if (root?.kind === "reported" || (root?.kind === "source" && base === node && derived.accessors[0] === "")) return root;
    return { kind: "state" };
  }
  return name?.class === "instance" || name?.class === "bundled" ? { kind: "source", node } : undefined;
}

// A mutating method called on state itself is SS1102, which `state.ts` reports.
function isPlainState(names: Names, node: Node): boolean {
  let base = unwrapAll(node);
  while (isPropertyAccessExpression(base)) base = unwrapAll(base.expression);
  return names.get(base)?.own?.kind === "state";
}

function rootOf(component: ComponentWork, names: Names, node: Node, work?: Work): Root {
  const inner = unwrapAll(node);
  if (!isCallExpression(inner)) return chainRoot(component, names, inner, work);
  const callee = inner.expression;
  if (!isPropertyAccessExpression(callee)) return undefined;
  const root = rootOf(component, names, callee.expression, work);
  if (root?.kind === "state") {
    const reported = mutating.has(callee.name.text) && isPlainState(names, callee.expression);
    return links.has(callee.name.text) || reported ? root : undefined;
  }
  if (root?.kind !== "source") return root;
  if (mutating.has(callee.name.text)) {
    if (work !== undefined) reportMutating(work, inner, callee);
    return { kind: "reported" };
  }
  if (!links.has(callee.name.text)) return undefined;
  return root.node === unwrapAll(callee.expression) && !readsState(component, names, inner) ? { kind: "source", node: inner } : root;
}

// The names a source starts from, through the derived constants the build evaluates.
export function namesOfSource(component: ComponentWork, names: Names, source: Node): Identifier[] {
  let base = unwrapAll(source);
  while (isCallExpression(base) || isPropertyAccessExpression(base)) base = unwrapAll(base.expression);
  if (!isIdentifier(base)) return [];
  const own = names.get(base)?.own;
  const argument = own?.kind === "derived" ? component.syntax.derivedCalls.get(own.derived)?.arguments[0] : undefined;
  return argument === undefined ? [base] : [base, ...namesOfSource(component, names, argument)];
}

function isMadeFromState(component: ComponentWork, names: Names, source: Node): boolean {
  const base = unwrapAll(source);
  if (isCallExpression(base) && isPropertyAccessExpression(base.expression)) {
    const { expression, name } = base.expression;
    const passed = links.has(name.text) ? [] : base.arguments.filter((argument) => !isFunctionLike(unwrapAll(argument)));
    return isMadeFromState(component, names, expression) || passed.some((argument) => readsState(component, names, argument));
  }
  const own = names.get(base)?.own;
  const argument = own?.kind === "derived" ? component.syntax.derivedCalls.get(own.derived)?.arguments[0] : undefined;
  return argument === undefined ? readsState(component, names, base) : isMadeFromState(component, names, argument);
}

export function isChain(component: ComponentWork, names: Names, derived: DerivedConstant): boolean {
  const argument = component.syntax.derivedCalls.get(derived)?.arguments[0];
  if (argument === undefined || derived.mask === 0 || derived.accessors[0] !== "") return false;
  return rootOf(component, names, argument)?.kind === "source";
}

export function resultOf(fn: ArrowFunction | FunctionExpression): Node | undefined {
  if (!isBlock(fn.body)) return fn.body;
  const returned: Node[] = [];
  walk(fn.body, (node) => {
    if (isFunctionLike(node)) return false;
    if (isReturnStatement(node) && node.expression !== undefined) returned.push(node.expression);
    return undefined;
  });
  return returned.length === 1 ? returned[0] : undefined;
}

function nameOfResult(result: Node | undefined): string {
  if (result === undefined) return "one of several results";
  if (isJsxFragment(result)) return "a fragment";
  if (isJsxElementLike(result)) return `the component \`<${jsxTagName(openingOf(result as SideElement))}>\``;
  return "an expression";
}

const short = (node: Node): string => {
  const [first = "", ...more] = node.getText().split("\n");
  return more.length === 0 ? first : `${first.trimEnd()} …`;
};

const openingOf = (element: SideElement): JsxTagged => (isJsxElement(element) ? element.openingElement : element);

// `children(item)`, or a call of another prop by its name.
export function isGivenCall(node: Node | undefined): node is CallExpression {
  if (node === undefined || !isCallExpression(node) || !isIdentifier(node.expression)) return false;
  const { text } = node.expression;
  for (let outer: Node = node; outer.parent !== undefined; outer = outer.parent) {
    if (!(isFunctionDeclaration(outer) || isArrowFunction(outer) || isFunctionExpression(outer)) || isMapCallback(outer)) continue;
    const pattern = outer.parameters[0]?.name;
    if (pattern !== undefined && isObjectBindingPattern(pattern) && declaredNames(pattern).some((name) => name.text === text)) return true;
  }
  return false;
}

// What a component that is the row and puts its own props on its element makes of `hidden`, or undefined for another object.
function hiddenThrough(work: Work, opening: JsxTagged, spread: JsxSpreadAttribute, fact: ComponentFact | undefined, fn: ComponentFunction, passes: boolean): "free" | (() => void) | undefined {
  const base = propsBase(spread.expression);
  if (base === undefined) return undefined;
  if (base.except.includes("hidden")) return "free";
  const name = `\`<${jsxTagName(opening)}>\``;
  const why = `${name} puts its props on its element, where the projection sets \`hidden\`.`;
  const given = opening.attributes.properties.find((property) => isJsxSpreadAttribute(property) || jsxAttributeName(property as JsxAttribute).toLowerCase() === "hidden");
  if (given !== undefined) {
    const isObject = isJsxSpreadAttribute(given);
    return () =>
      reportForm(work, given, isObject ? "A spread attribute on the row of a projection" : "A `hidden` attribute on the row of a projection, which sets it,", isObject ? `${why} The object could hold one too.` : why, isObject ? `Write out the attributes that \`${given.getText()}\` holds.` : "Leave the row out in the list, `.filter((item) => …)`, or put `hidden` on an element inside the row.");
  }
  if (fact?.hidden === undefined || !passes || !readsHidden(fn, spread, base.name)) return "free";
  return () => reportForm(work, opening.tagName, `${name} as the row of a projection, where ${fact.hidden} passes it a \`hidden\` that follows state,`, `${why} The row passes it state too, and the component reads \`hidden\` for more than the attribute, so the script of the component would need the value that the projection sets.`, "Give the row a component of its own, or show and hide the other use with a condition.");
}

const readsHidden = (fn: ComponentFunction, spread: JsxSpreadAttribute, base: string): boolean =>
  identifiersIn(fn).some((id) => id.text === base && id !== spread.expression && !isParameterDeclaration(id.parent) && !isBindingElement(id.parent) && !(isPropertyAccessExpression(id.parent) && (id.parent.name === id || id.parent.name.text !== "hidden")));

function rowOf(work: Work, callback: ArrowFunction | FunctionExpression, client: boolean, returned: Node | undefined = resultOf(callback), projection?: { component: ComponentWork; names: Names }): { row: SideElement; keyed: boolean } | undefined {
  const result = returned === undefined ? undefined : unwrapAll(returned);
  const isElement = result !== undefined && (isJsxElement(result) || isJsxSelfClosingElement(result));
  const isHost = isElement && isHostElement(work.tags, openingOf(result));
  const fact = isElement && !isHost ? factOf(work, openingOf(result)) : undefined;
  const found = isElement && !client ? elementOfComponent(work, fact, openingOf(result)) : undefined;
  const written = found === undefined || "given" in found ? undefined : found;
  if (client && isGivenCall(result)) {
    reportAt(work, ss1310, result, { kind: "given", text: result.getText() });
    return undefined;
  }
  const several = client && isElement && fact?.liveness === "live" ? severalAt(fact.several, openingOf(result)) : undefined;
  if (!isElement || (!isHost && (client ? fact === undefined || several !== undefined : written === undefined))) {
    if (isElement && isFailedTag(work, openingOf(result))) return undefined;
    reportAt(work, ss1300, result ?? callback, `${nameOfResult(result)}${isElement && several !== undefined ? chosenIn(several) : ""}`, isElement, found !== undefined && "given" in found ? jsxAttributeName(found.given) : undefined);
    return undefined;
  }
  const opening = openingOf(result);
  const hidden = findJsxAttribute(written === undefined ? opening : openingOf(written.element), "hidden");
  if (hidden !== undefined && !client) {
    reportForm(
      work,
      hidden,
      written === undefined ? "A `hidden` attribute on the row of a projection, which sets it," : `A \`hidden\` attribute on the element of \`<${jsxTagName(opening)}>\` as the row of a projection, which sets it,`,
      "The projection hides the rows it leaves out with this attribute.",
      "Leave the row out in the list, `.filter((item) => …)`, or put `hidden` on an element inside the row.",
      written?.file,
    );
  }
  const { slotted } = written ?? {};
  const own = slotted === undefined ? undefined : openingOf(slotted.element).attributes.properties.find((given) => isJsxSpreadAttribute(given) || jsxAttributeName(given as JsxAttribute).toLowerCase() === "hidden");
  if (own !== undefined) {
    const isObject = isJsxSpreadAttribute(own);
    reportForm(
      work,
      own,
      `A ${isObject ? "spread" : "`hidden`"} attribute on the element that \`<${jsxTagName(opening)}>\` gives \`<Slot>\` as the row of a projection, which sets \`hidden\`,`,
      isObject ? "The object could hold one too." : "The projection hides the rows it leaves out with this attribute.",
      isObject ? `Write out the attributes that \`${own.getText()}\` holds.` : "Leave the row out in the list, `.filter((item) => …)`, or put `hidden` on an element inside the row.",
      slotted?.isGiven === true ? undefined : written?.file,
    );
  }
  const top = written === undefined ? opening : openingOf(written.element);
  const spreads = client ? [] : top.attributes.properties.filter(isJsxSpreadAttribute).filter(({ expression }) => slotUses.get(top)?.value !== expression);
  const passes = projection !== undefined && opening.attributes.properties.filter(isJsxAttribute).some((given) => !isGiven(work, projection.component, given) && readsState(projection.component, projection.names, given));
  const spread = spreads.find((each) => written === undefined || hiddenThrough(work, opening, each, fact, written.fn, passes) !== "free");
  if (spread === undefined && spreads.length > 0 && fact?.hidden !== undefined) projection?.component.syntax.hiding.add(opening);
  if (spread !== undefined) {
    const through = written === undefined ? undefined : hiddenThrough(work, opening, spread, fact, written.fn, passes);
    if (typeof through === "function") through();
    else reportForm(
      work,
      spread,
      written === undefined ? "A spread attribute on the row of a projection" : `A spread attribute on the element of \`<${jsxTagName(opening)}>\` as the row of a projection`,
      "The projection sets `hidden` on the row, and the object could hold one too.",
      `Write out the attributes that \`${spread.getText()}\` holds.`,
      written?.file,
    );
  }
  const key = findJsxAttribute(opening, "key");
  if (key !== undefined && (!client || keyOf(key) !== undefined)) return { row: result, keyed: true };
  const item = callback.parameters[0]?.name;
  const tag = jsxTagName(opening);
  if (!reportAt(work, ss1301, opening.tagName, tag, item !== undefined && isIdentifier(item) ? item.text : "item")) return { row: result, keyed: false };
  const fields = item !== undefined && isObjectBindingPattern(item) ? keyFields.flatMap((field) => fieldNamed(item, field) ?? []) : [];
  work.keyless.push({ diagnostic: work.diagnostics.at(-1) as Diagnostic, tag, item: item !== undefined && isIdentifier(item) ? item : undefined, fields });
  return { row: result, keyed: false };
}

const keyFields = ["id", "key", "slug", "name"] as const;

const fieldNamed = (pattern: ObjectBindingPattern, field: string): Identifier | undefined => {
  const element = pattern.elements.find(({ name, propertyName, dotDotDotToken }) => dotDotDotToken === undefined && ((propertyName ?? name) as { text?: string } | undefined)?.text === field);
  return element?.name !== undefined && isIdentifier(element.name) ? element.name : undefined;
};

// The key that the type of the item offers, which is known only once the types are.
export function setKeyFixes(work: Work, types: ReadonlyMap<Node, Type>): void {
  const { queries } = work.input;
  const isKey = (type: Type | undefined, field?: string): boolean => type !== undefined && queries.names(type, field);
  for (const { diagnostic, tag, item, fields } of work.keyless) {
    const type = item === undefined ? undefined : types.get(item);
    const field = type === undefined || isKey(type) ? undefined : keyFields.find((name) => isKey(type, name));
    const key = item === undefined ? fields.find((name) => isKey(types.get(name)))?.text : isKey(type) ? item.getText() : field && `${item.getText()}.${field}`;
    if (key !== undefined) diagnostic.fix = ss1301.fix(tag, item?.getText() ?? "", key);
  }
}

// The list of a `{…}` whose `.map()` reads state in what it is called on. `reported` stands for one that has an error.
export function listForm(work: Work, component: ComponentWork, names: Names, expression: JsxExpression): ListForm | "reported" | undefined {
  const site = expression.expression === undefined ? undefined : unwrapAll(expression.expression);
  if (site === undefined || !isCallExpression(site)) return undefined;
  const callback = mapCallbackOf(site);
  const callee = site.expression;
  if (callback === undefined || !isPropertyAccessExpression(callee) || !readsState(component, names, callee.expression)) return undefined;
  const list = callee.expression;
  const root = rootOf(component, names, list, work);
  if (root === undefined) {
    if (isMadeFromState(component, names, list)) {
      refuse(
        work,
        list,
        "A `.map()` over state that goes through anything but property reads, `.filter()`, `.toSorted()`, `.toReversed()` and `.slice()`",
        "The compiler has to know which state the rows come from, and it follows those calls alone.",
        `Name the list first, \`const rows = $derived(${short(list)});\`, and write \`{rows.map((row) => <li key={row.id}>…</li>)}\`.`,
      );
    }
    refuse(
      work,
      list,
      "A `.map()` over a value that is not a chain of `.filter()`, `.toSorted()`, `.toReversed()` and `.slice()` on a build-time array",
      "The build writes every row and the browser shows, hides and orders them, so both have to start from one list.",
      `Compute the list in the component body, \`const rows = …;\`, and put what reads state in the chain: \`{rows.filter((row) => …).map((row) => <li key={row.id}>…</li>)}\`. If the rows themselves change, keep them in \`$state\`.`,
    );
  }
  if (root.kind !== "source") return "reported";
  if (callback.parameters.length > 2) refuse(work, callback, "The callback of a projection with a third parameter", "The browser moves the rows and has no list of them to pass.", `Read what is needed from \`${short(root.node)}\` before the list: \`const total = ${short(root.node)}.length;\`.`);
  const found = rowOf(work, callback, false, undefined, { component, names });
  return found?.keyed !== true ? "reported" : { site, list, source: root.node, row: found.row };
}

function keyOf(attribute: JsxAttribute): Node | undefined {
  const value = attribute.initializer;
  return value !== undefined && isJsxExpression(value) ? value.expression : value;
}

function isOptional(site: CallExpression): boolean {
  let node: Node = site;
  while (isCallExpression(node) || isPropertyAccessExpression(node) || isElementAccessExpression(node)) {
    if (node.questionDotToken !== undefined) return true;
    node = node.expression;
  }
  return false;
}

function parametersOf(names: Names, callback: ArrowFunction | FunctionExpression): RowParameter[] {
  const read = identifiersIn(callback);
  return callback.parameters.map(({ name }) => {
    const reads: Identifier[] = [];
    for (const id of read) {
      const found = names.get(id);
      const start = found?.declaration?.start;
      if (found?.class !== "iteration" || start === undefined || start < name.getStart() || start >= name.end) continue;
      found.class = "row";
      if (!callback.parameters.some((parameter) => contains(parameter, id))) reads.push(id);
    }
    return { pattern: rangeOf(name), names: declaredNames(name).map(({ text }) => text), reads: reads.map(rangeOf) };
  });
}

function reportRow(work: Work, at: Node, problem: RowProblem): "reported" {
  reportAt(work, ss1310, at, problem);
  return "reported";
}

const isRowTag = (names: Names, { tagName }: JsxTagged): boolean => [tagName, ...identifiersIn(tagName)].some((node) => names.get(node)?.class === "row");

function refuseRowTag(work: Work, opening: JsxTagged): undefined {
  const other = isHostElement(work.tags, opening) ? "" : " If the list is a constant, write it in a component of its own, `<Links />`: the build then writes its rows.";
  return refuse(work, opening.tagName, "A tag read from the item of a client-list row", "The browser copies one template for every row, so its tags are fixed.", `Write each kind of element in a condition: \`{item.level === 1 ? <h2>…</h2> : <h3>…</h3>}\`.${other}`);
}

function checkRowTag(work: Work, opening: JsxTagged, fact: ComponentFact | undefined): undefined {
  if (isHostElement(work.tags, opening)) return undefined;
  if (isFailedTag(work, opening)) return leave();
  const provided = fact === undefined ? providedContext(opening) : undefined;
  if (provided !== undefined) {
    const provider = jsxTagName(opening);
    return refuse(
      work,
      opening.tagName,
      `\`<${provider}>\` written in the callback of a client list`,
      "A provider belongs to the component that writes it, and the row is no component. What it gives is kept on the root of one.",
      `Write a component around it that returns the row, \`function Row({ item, children }) { return <li><${provider} value={{ item }}>{children}</${provider}></li>; }\`, and \`<Row item={item}>\` in the callback.`,
    );
  }
  const why = fact === undefined ? "a tag whose component the compiler cannot find" : "whose only client code may be on a tag held in a variable";
  const tag = jsxTagName(opening);
  return refuse(
    work,
    opening.tagName,
    `\`<${tag}>\` in a client-list row, ${why},`,
    "The browser makes the rows, so the compiler writes the component into the row and has to read its source.",
    fact === undefined ? `Declare it as a function, \`export function ${tag.split(".").at(-1)}(…) { … }\`, and import it by that name, with no object, \`const\` or package between.` : `Write the elements of \`${tag}\` by their own names, such as \`<button>\`.`,
  );
}

function callMade(value: Node): Node | undefined {
  let found: Node | undefined;
  walk(value, (node) => {
    if (found === undefined && madeInRows.has(node)) found = node;
    return undefined;
  });
  return found;
}

function checkRowValue(work: Work, value: Node, isRead?: (node: Node) => boolean): "reported" | undefined {
  const waits = awaitIn(value);
  if (waits !== undefined) return reportRow(work, waits, { kind: "await" });
  if (!holdsJsx(value)) return undefined;
  const made = unwrapAll(value);
  const isPlaced = isPlacedFunction(made);
  if (!isPlaced && (isRead === undefined || !isFunctionLike(made))) {
    const call = callMade(value);
    return call === undefined ? reportRow(work, value, { kind: "jsx" }) : reportRow(work, value, { kind: "given", text: call.getText() });
  }
  const read = identifiersIn(made).find((id) => {
    const declaration = declarationAround(id);
    return declaration !== undefined && !contains(made, declaration) && (isPlaced || isRead?.(id) === true);
  });
  return read === undefined ? undefined : reportRow(work, read, { kind: "made", text: read.text, prop: isJsxAttribute(value.parent.parent) ? jsxAttributeName(value.parent.parent) : "children" });
}

// Why a row takes no such attribute, and what to write.
export function whyBuildOnly(name: string): [why: string, fix: string] {
  if (name === "ref") return ["The rows come and go, and a ref names one element for as long as the page lives.", "Take the element from the event in a handler, `e.currentTarget`, or make the row a component that declares the `$ref` itself."];
  if (name === "use") return ["A behaviour needs a root of its own, and an element that the row writes is part of the root of the list.", "Make the element a component that writes the `use` itself, which starts it for each row, or write the code in a handler of the row."];
  return ["The rows start with the component that holds the list.", "Remove `load`, or write it where the component that holds the list is used."];
}

const buildOnly: ReadonlySet<string> = new Set(["ref", "use", "load"]);

export function rowBindings(work: Work, component: ComponentWork, names: Names, form: ClientListForm): BindingSyntax[] | "reported" {
  const bindings: BindingSyntax[] = [];
  let reported = false;
  const keep = (expression: JsxExpression, element: Node): void => {
    bindings.push({ expression, element, reads: readMask(component, names, expression.expression as Node), inRow: form });
  };
  const attribute = (node: JsxAttribute): void => {
    const name = jsxAttributeName(node);
    const value = node.initializer;
    if (name === "key" || /^on/i.test(name)) return;
    if (buildOnly.has(name)) refuse(work, node, `A \`${name}\` attribute in a client-list row`, ...whyBuildOnly(name));
    if (value === undefined || isStringLiteral(value)) return;
    const inner = isJsxExpression(value) ? value.expression : value;
    if (inner === undefined || isLiteralInitialiser(unwrap(inner))) return;
    if (checkRowValue(work, inner) === "reported") reported = true;
    else keep(value as JsxExpression, hostOf(value as JsxExpression));
  };
  const branch = (expression: JsxExpression, found: BranchForm): void => {
    const waits = found.conditions.map(awaitIn).find((wait) => wait !== undefined);
    if (waits !== undefined) {
      reportRow(work, waits, { kind: "await" });
      reported = true;
      return;
    }
    const reads = found.conditions.reduce((mask, condition) => mask | readMask(component, names, condition), 0);
    bindings.push({ expression, element: found.sides[0] as SideElement, reads, parts: found.conditions, branch: found, inRow: form });
    for (const side of found.sides) {
      sides.add(side);
      walk(side, visit);
    }
  };
  const part = (element: Node, tag: Node, found: ReturnType<typeof readPart>): void => {
    const { part: model, filled } = found;
    if (filled.length > 0 || model.instance) form.model.parts.push(model);
    if (filled.length === 0 && model.instance) bindings.push({ expression: tag as JsxExpression, element, reads: 0, parts: [], inRow: form, part: model, bare: true });
    for (const attribute of filled) {
      const expression = attribute.initializer as JsxExpression;
      if (checkRowValue(work, expression.expression as Node) === "reported") reported = true;
      else bindings.push({ expression, element, reads: givenMask(work, component, names, attribute), inRow: form, part: model });
    }
  };
  const isRead = (node: Node): boolean => readMask(component, names, node) !== 0 || readsRow(names, node);
  const start = (fact: ComponentFact | undefined): void => {
    form.model.ends ||= fact?.ends !== false;
    form.model.ids ||= fact?.ids !== false;
  };
  // The build calls a function that is given to a component, and each row has a copy of the components that it made.
  const follow = (value: Node): boolean => {
    const { functions } = functionIn(value, work.functions);
    for (const given of functions) {
      const found = declaredAs(given);
      if (found === undefined) continue;
      if ("path" in found) {
        const name = importedAs(work.input.tree, found.path);
        const fact = name === undefined ? undefined : work.input.facts?.get(name.specifier)?.get(name.name);
        if ((fact?.kind === "function" || fact?.kind === "giving") && fact.makes === undefined) continue;
        start(undefined);
      } else walk(found.node, (node) => {
        if ((isJsxElement(node) || isJsxSelfClosingElement(node)) && !isHostElement(work.tags, openingOf(node))) start(factOf(work, openingOf(node)));
        return undefined;
      });
      form.model.places = true;
    }
    return functions.length > 0;
  };
  const whole = (node: Node, opening: JsxTagged, fact: ComponentFact | undefined): void => {
    const { model } = form;
    const reading = new Set<JsxAttribute>();
    for (const given of opening.attributes.properties) {
      if (isJsxSpreadAttribute(given)) {
        if (propsBase(given.expression) !== undefined || !isRead(given.expression)) continue;
        refuse(work, given, `A spread on \`<${jsxTagName(opening)}>\` that reads the row or state`, "The browser passes each prop by its name, and an object does not show the names.", `Write out the props that \`${given.getText()}\` holds: \`<${jsxTagName(opening)} id={item.id} name={item.name} />\`.`);
      }
      if (!isJsxAttribute(given)) continue;
      const name = jsxAttributeName(given);
      if (name === "key" && node !== form.row) refuse(work, given, `A \`key\` attribute on \`<${jsxTagName(opening)}>\` in a client-list row`, ...onlyRow(jsxTagName(opening)));
      if (buildOnly.has(name)) refuse(work, given, `A \`${name}\` attribute on \`<${jsxTagName(opening)}>\` in a client-list row`, ...whyBuildOnly(name));
      const value = attributeValue(given);
      if (name === "key" || value === undefined || isStringLiteral(value) || isLiteralInitialiser(unwrap(value))) continue;
      if (!isHandlerProp(name)) follow(value);
      if (isGiven(work, component, given)) {
        if (isCalled(work, given) && isRead(value) && !changesState(component, names, value)) reading.add(given);
        continue;
      }
      const inner = unwrapAll(value);
      if (isJsxElement(inner) || isJsxSelfClosingElement(inner) || isJsxFragment(inner)) {
        model.places = true;
        walk(inner, visit);
      } else if (isPlacedFunction(inner)) {
        if (checkRowValue(work, value) === "reported") reported = true;
      } else if (isRead(value)) {
        if (checkRowValue(work, value, isRead) === "reported") reported = true;
        else reading.add(given);
      }
    }
    const pass = passOf(work, component, opening, (given) => reading.has(given), true);
    const given = pass?.attributes.filter((entry) => entry !== undefined) ?? [];
    const reads = given.reduce((mask, entry) => mask | (isState(entry) ? 1 << entry.bit : givenMask(work, component, names, entry)), pass?.reads ?? 0);
    const held = opening.attributes.properties.map((spread) => heldBy(component, spread)).find((found) => found !== undefined);
    if (pass !== undefined && held !== undefined) component.syntax.passes.push({ element: node, reads, pass, held, inRow: form });
    for (const entry of given) {
      const expression = isState(entry) ? undefined : entry.initializer;
      if (pass !== undefined && expression !== undefined && isJsxExpression(expression)) bindings.push({ expression, element: node, reads, pass, inRow: form });
    }
    start(fact);
    if (!isJsxElement(node)) return;
    model.places ||= significant(node.children).length > 0;
    for (const child of node.children) walk(child, visit);
  };
  const innerList = (expression: JsxExpression): BindingSyntax[] | "reported" | undefined => {
    const found = clientListForm(work, component, names, expression, form);
    if (found === undefined || found === "reported") return found;
    const inner = [found.form.model, ...found.form.model.shapes];
    form.model.lists.push(found.form.model);
    form.model.ends ||= inner.some(({ ends }) => ends);
    form.model.ids ||= inner.some(({ ids }) => ids);
    return found.bindings;
  };
  const sides = new Set<Node>();
  const visit = (node: Node): boolean | undefined => {
    const seen = attempt(() => ({ result: visitNode(node) }));
    if (seen !== undefined) return seen.result;
    reported = true;
    return isJsxElement(node) ? undefined : false;
  };
  const visitNode = (node: Node): boolean | undefined => {
    if (isJsxAttribute(node)) {
      attribute(node);
      return false;
    }
    if (isJsxSpreadAttribute(node) && slotUses.has(node.parent.parent)) refuse(work, node.parent.parent, "`<Slot>` in a client-list row, with an attribute that follows the item or state,", "The browser makes the rows, and what a component is given is known only to the build.", "Write the component that has the `<Slot>` in the row, and give it the element there: `<li key={item.id}><Item render={<a href={item.href} />}>{item.name}</Item></li>`.");
    if (isJsxSpreadAttribute(node)) refuse(work, node, "A spread attribute in a client-list row", "The browser makes the rows, and the compiler writes one statement for each attribute it can see.", `Write out the attributes that \`${node.getText()}\` holds, such as \`title={item.title}\`.`);
    if (isJsxExpression(node)) {
      if (node.expression === undefined || isLiteralInitialiser(unwrap(node.expression))) return false;
      const found = branchForm(node.expression);
      const inner = found === undefined ? innerList(node) : undefined;
      if (found !== undefined) branch(node, found);
      else if (inner === "reported") reported = true;
      else if (inner !== undefined) bindings.push(...inner);
      else if (isJsxElement(node.parent) && !isHostElement(work.tags, node.parent.openingElement) && follow(node.expression)) {
        const isChecked = isRead(node.expression) || isPlacedFunction(unwrapAll(node.expression));
        if (isChecked && checkRowValue(work, node.expression, isRead) === "reported") reported = true;
        return false;
      } else if (checkRowValue(work, node.expression) === "reported") reported = true;
      else if (isPlacedFunction(unwrapAll(node.expression))) return false;
      else keep(node, hostOf(node));
      return false;
    }
    if (!isJsxElement(node) && !isJsxSelfClosingElement(node)) return undefined;
    const opening = openingOf(node);
    if (isRowTag(names, opening)) return refuseRowTag(work, opening);
    const fact = isHostElement(work.tags, opening) ? undefined : factOf(work, opening);
    if (fact?.liveness === "static" || fact?.liveness === "live") {
      if (isWholeUse(opening) || isWholeFact(work, fact, form.outer !== undefined)) whole(node, opening, fact);
      else part(node, opening.tagName, readPart(work, opening, fact, node === form.row));
      return false;
    }
    if (fact === undefined && !isHostElement(work.tags, opening) && !isFailedTag(work, opening) && !jsxTagName(opening).endsWith(".Provider") && !opening.attributes.properties.some((given) => isRead(given))) {
      whole(node, opening, undefined);
      return false;
    }
    return checkRowTag(work, opening, fact);
  };
  walk(form.row, visit);
  return reported ? "reported" : bindings;
}

function hasPlainParent({ parent }: JsxExpression): boolean {
  if (!isJsxElement(parent)) return false;
  const { openingElement } = parent;
  return /^[a-z][a-z\d]*$/.test(jsxTagName(openingElement)) && openingElement.attributes.properties.every((attribute) => isJsxAttribute(attribute) && jsxAttributeName(attribute) !== "is");
}

function checkCallback(work: Work, callback: ArrowFunction | FunctionExpression): void {
  const third = callback.parameters[2];
  if (third !== undefined) reportForm(work, third, "The callback of a client list with a third parameter", "A row is made again when its item or its position changes, not when the list does.", `Read the list by its own name in the place of \`${third.getText()}\`.`);
  const special = callback.parameters.find(({ initializer, dotDotDotToken }) => initializer !== undefined || dotDotDotToken !== undefined);
  if (special !== undefined) reportForm(work, special, "A default value or a rest parameter in the callback of a client list", "The compiler writes the item where the row reads it.", "Take the item by a plain name and put the default where it is read: `{item.label ?? \"none\"}`.");
  if (isBlock(callback.body)) {
    const other = callback.body.statements.find((statement, index) => index > 0 || !isReturnStatement(statement));
    if (other !== undefined) reportForm(work, other, "A statement beside the `return` in the callback of a client list", "Each binding of a row is written on its own, so nothing is computed once for the row.", "Compute it in the list, `const rows = $derived(items.map((item) => ({ ...item, label: … })));`, or make the row a component with a `$derived`.");
  }
  if (isFunctionExpression(callback) && (readsThis(callback) || identifiersIn(callback).some(({ text }) => text === "arguments"))) {
    reportForm(work, callback, "The callback of a client list that reads `this` or `arguments`", "The compiler writes the item where the row reads it, and calls no callback.", "Write an arrow function and name its parameters: `(item, index) => …`.");
  }
}

export function clientListForm(
  work: Work,
  component: ComponentWork,
  names: Names,
  expression: JsxExpression,
  outer?: ClientListForm,
): { form: ClientListForm; bindings: BindingSyntax[] } | "reported" | undefined {
  const site = expression.expression === undefined ? undefined : unwrapAll(expression.expression);
  const callback = site !== undefined && isCallExpression(site) ? mapCallbackOf(site) : undefined;
  if (site === undefined || !isCallExpression(site) || callback === undefined || !isPropertyAccessExpression(site.expression)) return undefined;
  const source = site.expression.expression;
  if (outer === undefined ? rootOf(component, names, source)?.kind !== "state" : !holdsJsx(callback)) return undefined;
  const before = work.diagnostics.length;
  checkCallback(work, callback);
  const wait = outer === undefined ? undefined : awaitIn(source);
  if (wait !== undefined) return reportRow(work, wait, { kind: "await" });
  const result = resultOf(callback);
  const branch = result === undefined ? undefined : branchForm(result);
  const isWhole = branch !== undefined && branch.sides.length > 1 && branch.sides.length === casesOf(branch.test).length;
  const parameters = parametersOf(names, callback);
  const readsOf = (nodes: readonly Node[]): number => nodes.reduce((mask, node) => mask | readMask(component, names, node), 0);
  const conditions = isWhole ? branch.conditions : [];
  const waits = conditions.map(awaitIn).find((found) => found !== undefined);
  if (waits !== undefined) return reportRow(work, waits, { kind: "await" });
  const parts = [source, ...callback.parameters, ...conditions];
  const reads = readsOf(parts);
  const forms: ClientListForm[] = [];
  const found: BindingSyntax[] = [];
  for (const side of isWhole ? branch.sides : [result]) {
    const row = rowOf(work, callback, true, side)?.row;
    if (row === undefined) return "reported";
    const attribute = findJsxAttribute(openingOf(row), "key");
    const key = (attribute && keyOf(attribute)) ?? row;
    const literal = attribute?.initializer;
    const wait = awaitIn(key);
    if (wait !== undefined) return reportRow(work, wait, { kind: "await" });
    const model: ClientListWork = {
      still: !hasPlainParent(expression),
      again: false,
      given: reads,
      marker: -1,
      site: rangeOf(site),
      source: rangeOf(source),
      optional: isOptional(site),
      key: rangeOf(key),
      literalKey: literal !== undefined && isStringLiteral(literal) ? decodeReferences(literal.text) : undefined,
      row: rangeOf(row),
      root: undefined,
      parameters,
      mask: reads,
      scope: undefined,
      elements: [],
      bindings: [],
      conditionals: [],
      fill: [],
      parts: [],
      ...plainList,
      lists: [],
      shapes: [],
    };
    const form: ClientListForm = { site, row, model, ...(outer === undefined ? {} : { outer }) };
    forms.push(form);
    const inRow = rowBindings(work, component, names, form);
    if (inRow === "reported" || attribute === undefined || work.diagnostics.length > before) return "reported";
    const rowReads = inRow.reduce((mask, found) => mask | found.reads, readsOf(callback.parameters));
    model.mask |= rowReads;
    model.again = (reads & rowReads) !== 0;
    if (isJsxExpression(attribute.initializer as Node)) found.push({ expression: attribute.initializer as JsxExpression, element: row, reads: 0, inRow: form, key: true });
    found.push(...inRow);
  }
  const [form, ...others] = forms as [ClientListForm, ...ClientListForm[]];
  const { model } = form;
  model.shapes.push(...others.map((other) => other.model));
  model.choice = isWhole ? testOf(branch.test) : undefined;
  model.mask = forms.reduce((mask, other) => mask | other.model.mask, 0);
  model.again = forms.some((other) => other.model.again);
  const inRow = outer === undefined ? {} : { inRow: outer };
  return { form, bindings: [...forms.map((each) => ({ expression, element: each.row, reads: model.mask, parts, clientList: each, ...inRow })), ...found] };
}

const casesOf = ({ yes, no }: Test): number[] => [yes, no].flatMap((found) => (typeof found === "number" ? (found < 0 ? [] : [found]) : casesOf(found)));

export function checkRowControl(work: Work, names: Names, attribute: JsxAttribute, value: Node): void {
  const inner = unwrap(value);
  if (names.get(inner)?.own?.kind !== "state") return;
  const name = jsxAttributeName(attribute);
  refuse(
    work,
    attribute,
    `\`${name}\` bound to a state variable alone in a client-list row`,
    "Every row would hold the same value, and what a visitor enters in one would change them all.",
    name === "checked" ? `Bind what belongs to the row: \`checked={item.done}\`, or \`checked={${inner.getText()} === item.id}\`.` : `Bind what belongs to the row: \`${name}={item.${name}}\`, and set it in \`onInput\` with a new list.`,
  );
}

function givenCallsIn(value: Node): readonly Node[] {
  const node = unwrapAll(value);
  if (isGivenCall(node)) return [node];
  const sides = isBinaryExpression(node) && node.operatorToken.kind === SyntaxKind.AmpersandAmpersandToken ? [node.right] : sidesOf(node);
  return sides.flatMap(givenCallsIn);
}

const mayBeElement = (work: Work, type: Type | undefined): boolean => {
  const verdict = type === undefined ? "unknown" : work.input.queries.serialisable(type, true);
  return verdict === "html" || verdict === "unknown";
};

export function isRowText(work: Work, node: Node, type: Type | undefined): boolean {
  if (!mayBeElement(work, type)) return true;
  const text = work.input.tree.text.slice(node.getStart(), node.end);
  const calls = givenCallsIn(node);
  const types = calls.length === 0 || calls[0] === unwrapAll(node) ? undefined : work.input.session.types(calls);
  const given = calls.find((_, index) => types === undefined || mayBeElement(work, types[index]));
  // The function was refused as a value of the page, which is the same mistake.
  if (given !== undefined) work.diagnostics.splice(0, Infinity, ...work.diagnostics.filter(({ code, start }) => code !== ss1131.code || start !== node.getStart()));
  reportRow(work, node, given !== undefined ? { kind: "given", text: given.getText() } : { kind: "type", text, type: type === undefined ? "unknown" : work.input.session.typeToString(type) });
  return false;
}

const noScript: ReadonlySet<string> = new Set(["textarea", "title", "option", "colgroup", "style", "script", "iframe", "noscript"]);

export function holdsIsland(work: Work, component: ComponentWork): boolean {
  const root = component.syntax.rootElement as SideElement;
  if (component.core !== undefined || component.rootless || isJsxSelfClosingElement(root) || !component.rootHtml) return false;
  const names = hostNames(work.tags, openingOf(root)) ?? [];
  return !names.some((name) => noScript.has(name) || voidElements.has(name)) && !component.bindings.some(({ element, target }) => element === -1 && target.kind === "text");
}

export function checkListPosition(work: Work, component: ComponentWork, expression: JsxExpression, what: "A projection" | "A client list", inRow?: SideElement): void {
  const root = component.syntax.rootElement as HostElement;
  const name = what === "A projection" ? "The list" : "This list";
  const where = (place: string, why: string, fix: string): never => refuse(work, expression, `${what} ${place}`, why, fix);
  if (!isHtml(work, expression, root)) where("inside `<svg>` or `<math>`", `${name} makes and hides HTML elements.`, "Draw the shapes in one attribute that follows state, `<path d={points} />`, or make the list one of `<li>` elements beside the drawing.");
  if (innerLoop(expression, inRow ?? root) !== undefined) where("inside a loop", `${name} has one place in the component, and a loop would make many.`, "Make the outer row a component of its own that takes its item as a prop and holds this list.");
  if (!isJsxElement(expression.parent)) where("that is not a child of an element", "The rows stand in the element around them, and a fragment is none.", "Put an element around the list: `<ul>{…}</ul>`.");
}

export function setProjections(work: Work): void {
  for (const component of rootedComponents(work)) {
    const { syntax } = component;
    for (const { expression, list, reads } of syntax.bindings) {
      const element = list === undefined ? undefined : syntax.marked.get(list.row);
      if (list === undefined || element === undefined) continue;
      component.projections.push({
        element,
        each: placeOf(work, component, expression).each,
        site: rangeOf(list.site),
        list: rangeOf(list.list),
        row: rangeOf(list.row),
        source: rangeOf(list.source),
        optional: work.input.tree.text.slice(list.list.getStart(), list.site.arguments[0]?.getStart()).includes("?."),
        mask: reads,
        component: !isHostElement(work.tags, openingOf(list.row)),
        scope: component.elements.find(({ marker }) => marker === element)?.scope,
      });
    }
    component.projections.sort((a, b) => a.site.start - b.site.start);
  }
}

// The fields a pattern takes, or false for one that needs the whole value.
function readsOfPattern(pattern: ObjectBindingPattern, path: readonly string[], found: FieldRead[]): boolean {
  return pattern.elements.every((element) => {
    const { name } = element;
    const key = element.propertyName ?? name;
    if (element.dotDotDotToken !== undefined || key === undefined || !isIdentifier(key) || name === undefined) return false;
    const inner = [...path, key.text];
    if (isObjectBindingPattern(name)) return element.initializer === undefined && readsOfPattern(name, inner, found);
    if (!isIdentifier(name)) return false;
    found.push({ path: inner, key: undefined, node: name });
    return true;
  });
}

function readsOfItem(work: Work, names: Names, fn: ArrowFunction | FunctionExpression, indexed: boolean, found: FieldRead[]): boolean {
  if (fn.parameters.length > 2) return false;
  if (isFunctionExpression(fn) && identifiersIn(fn).some(({ text }) => text === "arguments")) return false;
  return fn.parameters.every((parameter, index) => {
    if (parameter.dotDotDotToken !== undefined) return false;
    const { name } = parameter;
    if (index === 1 && indexed) return true;
    if (isObjectBindingPattern(name)) return readsOfPattern(name, [], found);
    if (!isIdentifier(name)) return false;
    const start = name.getStart();
    return identifiersIn(fn).every((id) => id === name || names.get(id)?.declaration?.start !== start || readOfItem(work, id, found));
  });
}

function readOfItem(work: Work, id: Identifier, found: FieldRead[]): boolean {
  if (assignmentOf(accessedFrom(id)) !== undefined) {
    reportCaptureAssigned(work, accessedFrom(id), id.text);
    return true;
  }
  const { chain, path, key } = chainOf(work, id);
  if ((path.length === 0 && key === undefined) || path.includes("__proto__")) return false;
  found.push({ path, key, base: key && chain, node: key === undefined ? chain : chain.parent });
  return true;
}

// Collects the fields read of each item in every use of an array, or answers false when a use needs the whole item.
function followUse(work: Work, component: ComponentWork, names: Names, from: Node, found: FieldRead[]): boolean {
  const { syntax } = component;
  let node = from;
  while (isWrapper(node.parent)) node = node.parent;
  const { parent } = node;
  if (isPropertyAccessExpression(parent) && parent.expression === node) {
    const method = parent.name.text;
    if (method === "length") return true;
    const call = parent.parent;
    if (!isCallExpression(call) || call.expression !== parent) return false;
    if (syntax.bindings.some(({ list }) => list?.site === call)) return true;
    if (!links.has(method)) return false;
    if (method === "filter" || method === "toSorted") {
      const callback = call.arguments[0];
      if (callback === undefined || !(isArrowFunction(callback) || isFunctionExpression(callback))) return false;
      if (!readsOfItem(work, names, callback, method === "filter", found)) return false;
    }
    return followUse(work, component, names, call, found);
  }
  for (const [derived, call] of syntax.derivedCalls) {
    if (call.arguments[0] !== node) continue;
    if (derived.accessors[0] !== "") return false;
    const start = derived.declaration.start;
    const uses = identifiersIn(component.fn).filter((id) => {
      const own = names.get(id)?.own;
      return own?.kind === "derived" && own.derived === derived && id.getStart() !== start;
    });
    return uses.every((id) => followUse(work, component, names, id, found));
  }
  return false;
}

export function fieldsOfItems(work: Work, component: ComponentWork, names: Names, source: Node): FieldRead[] | undefined {
  const found: FieldRead[] = [];
  return followUse(work, component, names, source, found) ? found : undefined;
}
