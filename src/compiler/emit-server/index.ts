import { decodeReferences } from "../html-tables.ts";
import { cachesIn, changesInPlace } from "../analyse/changed.ts";
import { assignmentOf, holdsJsx } from "../analyse/classify.ts";
import { sideOf } from "../analyse/branches.ts";
import type { Binding, ClientList, ComponentModel, GivenMember, HandlerMember, MarkedElement, ModuleModel, Projection, Range } from "../analyse/model.ts";
import { isHanded, isPassed, isSideComponent, markerOf } from "../analyse/ids.ts";
import { borrowsTemplate, hasInstances, listsIn } from "../analyse/rows.ts";
import { isWithin, rangeOf, refusalOf } from "../analyse/index.ts";
import { initialOf } from "../analyse/resource.ts";
import type { Diagnostic } from "../diagnostics/index.ts";
import { hasVariant } from "../reexports.ts";
import { type CopiedRange, createSplice, type Splice } from "../splice.ts";
import {
  calledTags,
  elementTags,
  isBinaryExpression,
  isJsxAttribute,
  isStringLiteral,
  jsxAttributeName,
  jsxOpenings,
  jsxTagName,
  slotUses,
  attributeValue,
  type CallExpression,
  type ComponentFunction,
  componentFunctions,
  isAwaitExpression,
  isBlock,
  isCallExpression,
  isCalledAtOnce,
  isComponentFunction,
  identifiersIn,
  isClassDeclaration,
  isDeleteExpression,
  isExportAssignment,
  isNewExpression,
  isTaggedTemplateExpression,
  isExportDeclaration,
  isExpressionStatement,
  isInterfaceDeclaration,
  isTypeAliasDeclaration,
  moduleConstants,
  type Statement,
  exportsOf,
  isLiteralInitialiser,
  NodeFlags,
  topLevelNames,
  valueImports,
  isFunctionDeclaration,
  isPlacedFunction,
  placedFunctions,
  isFunctionLikeDeclaration,
  handlerProps,
  isHandlerProp,
  isIdentifier,
  isImportDeclaration,
  isJsxElementLike,
  isJsxOpeningElement,
  isShorthandPropertyAssignment,
  isVariableDeclaration,
  type JsxAttribute,
  type JsxTagged,
  type Node,
  providedContext,
  runeOf,
  type SourceFile,
  headImportNames,
  isVariableStatement,
  objectsNamed,
  openStatements,
  importsTestHelpers,
  unwrap,
  unwrapAll,
  waitsForSide,
  walk,
  functionNameOf,
} from "../ts/nodes.ts";
import { writeRowBranch } from "./branches.ts";
import { headTargets } from "./head.ts";
import { emitJsx, guardOf, emitTop, type LiveParts, literal, type Piece, positionOf, propertyKey, reportsTo, type ServerEmit, type SideState, readsItem } from "./jsx.ts";
import { fedParameter, idName, isOwned, markerParts, maxSent, ownTest, parametersOf, rootPart, rootTest, sentBit, stillParameter, stillTest, writeOuter } from "./markers.ts";

export interface EmitServerInput {
  file: string;
  sourceText: string;
  tree: SourceFile;
  model: ModuleModel | undefined;
  pageModule?: boolean;
  rootLayout?: boolean;
  library?: boolean;
  // Whether a specifier leads to a module of the site.
  isSite?: (specifier: string) => boolean;
  comparesHandlers?: boolean;
  // The components of the module that a tag of a live component may hold.
  named?: readonly string[];
  treeOf(file: string): SourceFile;
}

export interface EmitServerResult {
  code: string;
  ranges: readonly CopiedRange[];
  notes: boolean;
  diagnostics: readonly Diagnostic[];
}

// The state that has no value yet where the build renders the component before its live props have one.
// Whether what a value reads has arrived where the build renders it: `$got` for the live props, `$fed` for the fields of contexts.
function arrivedTest(component: ComponentModel, mask: number): string | undefined {
  const fields = component.states.reduce((all, { origin, bit }) => (origin === "context" ? all | (1 << bit) : all), 0);
  const tests = [...(component.late && (mask & lateMask(component)) !== 0 ? ["$got"] : []), ...(component.unfed && (mask & fields) !== 0 ? ["$fed"] : [])];
  return tests.length === 0 ? undefined : tests.join(" && ");
}

const lateMask = ({ receives, starts }: ComponentModel): number => [...receives.map(({ state }) => state), ...starts].reduce((all, state) => (state === undefined ? all : all | (1 << state.bit)), 0);

const showsLate = (component: ComponentModel): boolean => component.live && component.late && (shownMask(component) & lateMask(component)) !== 0;

const data = (island: string | undefined): string => (island === undefined || island === "never" ? "" : `, $data = $island(${literal(island === "late" ? "always" : island)})`);

// What the markup of a component shows. A component in it that is handed a value shows it itself, and a behaviour takes it when it starts.
const shownMask = (component: ComponentModel): number =>
  [component, ...listsIn(component)]
    .flatMap((one) => [...one.bindings.filter(({ target }) => target.kind !== "pass" && target.kind !== "behaviour"), ...one.conditionals, ...one.lists, ...("projections" in one ? one.projections : [])])
    .reduce((all, { mask }) => all | mask, 0);

// The fields of a context that the markup of a live component shows.
function shownFields(component: ComponentModel, name: string): string {
  const mask = shownMask(component);
  const fields = component.channels.filter((channel) => channel.kind === "context" && channel.context === name).flatMap((channel) => channel.fields);
  return fields.filter(({ state }) => state !== undefined && (mask & (1 << state.bit)) !== 0).map((field) => field.name).join(" ");
}

const lifecycleRunes: ReadonlySet<string | undefined> = new Set(["$effect", "$client"]);

interface Loose {
  inTests: ReadonlySet<Node>;
  outside: ReadonlySet<Node>;
  outermost: ReadonlySet<Node>;
}

function jsxOutsideComponents(tree: SourceFile, file: string, components: ReadonlySet<Node>, diagnostics: Diagnostic[]): Loose {
  const inTests = new Set<Node>();
  const outside = new Set<Node>();
  const outermost = new Set<Node>();
  const test = importsTestHelpers(tree);
  let end = 0;
  walk(tree, (node) => {
    if (components.has(node)) return false;
    if (isJsxElementLike(node)) {
      (test ? inTests : outside).add(node);
      if (test) return false;
      if (node.getStart() >= end) {
        outermost.add(node);
        end = node.end;
      }
    }
    if (runeOf(node) === "$id") {
      diagnostics.push(
        refusalOf(
          file,
          rangeOf(node),
          "A call of `$id()` outside a component function",
          "`$id()` needs the render context, so it must be inside a component function.",
          "Write `const id = $id();` in the component that needs the id, and pass it as an argument to this function.",
        ),
      );
    }
    return undefined;
  });
  return { inTests, outside, outermost };
}

function awaits(root: Node): boolean {
  let found = false;
  walk(root, (node) => {
    if (isFunctionLikeDeclaration(node)) return false;
    found ||= isAwaitExpression(node);
    return undefined;
  });
  return found;
}

function indentBefore(source: string, offset: number): string | undefined {
  const lineStart = source.lastIndexOf("\n", offset - 1) + 1;
  const lead = source.slice(lineStart, offset);
  return /^[ \t]*$/.test(lead) ? lead : undefined;
}

const isAt = (node: Node, range: Range): boolean => node.getStart() === range.start && node.end === range.end;

function isFoundByMarker(component: ComponentModel, list: ClientList, marker: number): boolean {
  return isPassed(component, marker) || component.handlers.some(({ element, delegated }) => delegated && element === marker) || (marker !== list.root && sideOf(list, marker) !== marker);
}

function liveParts(components: readonly ComponentModel[], out: Splice, helpers: Set<string>, source: string, { rowGives, kept }: Pick<ModuleModel, "rowGives" | "kept"> = { rowGives: [], kept: [] }): LiveParts | undefined {
  const live = components.filter((component) => component.live);
  const idle = new Set(components.filter((component) => component.idle && isOwned(component)).map(({ root }) => root.start));
  if (live.length + idle.size === 0) return undefined;
  const roots = new Map<number, ComponentModel>(live.map((component) => [component.root.start, component]));
  const elementsOf = (component: ComponentModel): MarkedElement[] => [...component.elements, ...listsIn(component).flatMap(({ elements }) => elements)];
  const marked = new Map<number, [ComponentModel, MarkedElement]>(
    live.flatMap((component) =>
      [...component.elements, ...listsIn(component).flatMap((list) => list.elements.filter(({ marker }) => isFoundByMarker(component, list, marker)))].map(
        (element): [number, [ComponentModel, MarkedElement]] => [element.opening.start, [component, element]],
      ),
    ),
  );
  const bindings = live.flatMap((component) => [...component.bindings, ...listsIn(component).flatMap((list) => list.bindings)]);
  const bound = bindings.filter(({ held }) => held === undefined).flatMap((binding) => writtenIn(binding).map(({ range }) => range));
  const inRows = live.flatMap((component) => listsIn(component)).flatMap(({ conditionals }) => conditionals);
  const ownerAt = (node: Node): ComponentModel | undefined => {
    const at = node.getStart();
    return live.findLast(({ root }) => root.start <= at && at < root.end);
  };
  const ownerOf = (node: Node): ComponentModel => ownerAt(node) as ComponentModel;
  const given = live.flatMap((component) => component.channels.flatMap(({ kind, fields }) => (kind === "provider" ? fields : [])).flatMap(({ value, mask }) => (value === undefined ? [] : [{ component, value, mask }])));
  // A plain constant that follows a field is worked out by the build without a rune around it.
  const plainly = live.filter(({ unfed }) => unfed).flatMap((component) => component.derived.map(({ expression, mask }) => ({ component, value: expression, mask })));
  const fieldAt = (node: Node) => given.find(({ value }) => isAt(node, value)) ?? (isVariableDeclaration(node.parent) ? plainly.find(({ value }) => isAt(node, value)) : undefined);
  return {
    after(opening: JsxTagged): readonly Piece[] {
      const at = opening.getStart();
      const root = roots.get(at);
      if (root !== undefined) return rootPart(out, helpers, root, source);
      if (idle.has(at)) return [() => out.insert('$own ?? ""')];
      const found = marked.get(at);
      return found === undefined ? [] : markerParts(out, helpers, found[0], found[1], source);
    },
    mayBePlace(opening: JsxTagged): boolean {
      const root = roots.get(opening.getStart());
      return root?.passive === true && root.mayHold;
    },
    core(opening: JsxTagged) {
      const root = roots.get(isJsxOpeningElement(opening) ? opening.parent.getStart() : opening.getStart());
      if (root?.core === undefined) return undefined;
      // The component that is the root has no marker of its own.
      const passes = root.core.forms > 1 && isPassed(root, -1);
      return () => writeOuter(out, helpers, root, source, passes);
    },
    anchor(node: Node) {
      const root = roots.get(node.getStart());
      if (root === undefined || !root.rootless || !isAt(node, root.root)) return undefined;
      const ids = root.channels.filter(({ kind }) => kind === "provider").map(({ id }) => id);
      return { ids: [root.id, ...ids].join(" "), still: root.passive ? stillTest(root) : undefined, pieces: rootPart(out, helpers, root, source) };
    },
    skipsHandlers(opening: JsxTagged): boolean {
      const at = opening.getStart();
      return live.some((component) => component.root.start <= at && at < component.root.end);
    },
    own(opening: JsxTagged) {
      const found = marked.get(opening.getStart());
      const passed = found !== undefined && isHanded(found[0], found[1].marker);
      return found === undefined || !passed ? undefined : { test: ownTest(found[0]), pieces: markerParts(out, helpers, found[0], found[1], source, isSideComponent(found[0], found[1].marker) ? "data-r" : "data-o") };
    },
    isShared(attribute: JsxAttribute) {
      const value = attributeValue(attribute);
      const found = kept.includes(attribute.getStart()) ? marked.get((attribute.parent.parent as JsxTagged).getStart()) : undefined;
      if (found !== undefined && isPassed(found[0], found[1].marker)) return true;
      return rowGives.includes(attribute.getStart()) || (value !== undefined && live.some(({ gives }) => gives.some(({ prop, value: given }) => !isHandlerProp(prop) && isAt(value, given))));
    },
    isSettled(attribute: JsxAttribute) {
      const value = attributeValue(attribute);
      return value !== undefined && live.some(({ gives }) => gives.some(({ value: given, source: from }) => from.kind === "expression" && from.settled && isAt(value, given)));
    },
    inRow(opening: JsxTagged) {
      const at = opening.getStart();
      for (const component of live) {
        for (const list of listsIn(component)) {
          const element = list.elements.find((found) => found.opening.start === at);
          const part = list.parts.find(({ marker }) => marker === element?.marker);
          if (element !== undefined && part !== undefined) return { part, mark: marked.has(at) ? markerParts(out, helpers, component, element, source) : [] };
        }
      }
      return undefined;
    },
    isIdle: (opening: JsxTagged) => idle.has(opening.getStart()),
    rowMark(opening: JsxTagged) {
      const [component, element] = marked.get(opening.getStart()) ?? [];
      if (component === undefined || element === undefined || !component.projections.some((list) => list.component && list.element === element.marker)) return undefined;
      if (isPassed(component, element.marker)) return undefined;
      return markerParts(out, helpers, component, element, source).slice(0, 1);
    },
    bare(node: Node) {
      const component = ownerAt(node);
      return component?.passive === true ? stillTest(component) : undefined;
    },
    rootOf(opening: JsxTagged) {
      const root = roots.get(opening.getStart());
      return root === undefined ? undefined : rootTest(root);
    },
    sent(opening: JsxTagged) {
      const [component, element] = marked.get(opening.getStart()) ?? [];
      if (component === undefined || element === undefined || component.passive) return 0;
      const top = component.lists.find((list) => listsIn({ lists: [list] }).some(({ elements }) => elements.includes(element)));
      if (top === undefined || !hasInstances(top)) return 0;
      const slots = listsIn({ lists: [top] }).flatMap(({ bindings }) => bindings).flatMap(({ element: marker, target }) => (marker === element.marker && target.kind === "pass" ? [target.slot] : []));
      return [...new Set(slots)].filter((slot) => slot <= maxSent).reduce((all, slot) => all | sentBit(slot), 0);
    },
    borrows(list: ClientList, site: Node) {
      const component = ownerAt(site);
      if (component === undefined || component.passive) return false;
      return listsIn(component).some((outer) => outer.lists.includes(list) && borrowsTemplate(component, outer, list));
    },
    island: (opening: JsxTagged) => !["never", "late"].includes(roots.get(opening.getStart())?.island ?? "never"),
    provided(node: Node): readonly string[] {
      const root = roots.get(node.getStart());
      return root === undefined || !isAt(node, root.root) ? [] : root.channels.filter(({ kind, around }) => kind === "provider" && !around).map(({ name }) => name);
    },
    projection(expression: Node): [Projection, number] | undefined {
      const inner = unwrapAll(expression);
      for (const { projections } of live) {
        const slot = projections.findIndex(({ site }) => isAt(inner, site));
        if (slot !== -1) return [projections[slot] as Projection, slot];
      }
      return undefined;
    },
    clientList: (expression: Node) => live.flatMap((component) => listsIn(component)).find(({ site }) => isAt(unwrapAll(expression), site)),
    isRow: (element: Node, side: SideState) =>
      live.some((component) => component.projections.some(({ row }) => isAt(element, row)) || (side !== "off" && listsIn(component).some(({ row }) => isAt(element, row)))),
    shapeOf: (element: Node) => live.flatMap((component) => listsIn(component)).flatMap(({ row, shapes }) => (shapes.length === 0 ? [] : [[row, ...shapes.map((shape) => shape.row)].findIndex((range) => isAt(element, range))])).find((at) => at >= 0),
    wrapper(expression: Node): readonly Piece[] | undefined {
      const found = marked.get(expression.getStart());
      return found?.[1].wrapper === true ? markerParts(out, helpers, found[0], found[1], source) : undefined;
    },
    branch: (expression: Node) => [...live.flatMap((component) => component.conditionals), ...inRows].find(({ site }) => isAt(expression, site)),
    isInRow: (conditional) => inRows.includes(conditional),
    urlsOf: (spread: Node) => bindings.flatMap(({ held, target, expression }) => (held !== undefined && target.kind === "url" && isAt(spread, expression) ? [held] : [])),
    calledAt: (expression: Node) => bindings.find((binding) => binding.held === undefined && isAt(expression, binding.expression))?.called,
    behaviourAt(expression: Node) {
      const component = live.find((one) => one.bindings.some(({ target, expression: range }) => target.kind === "behaviour" && isAt(expression, range)));
      const binding = component?.bindings.find(({ expression: range }) => isAt(expression, range));
      const element = component?.elements.find(({ marker }) => marker === binding?.element);
      const isMarked = component !== undefined && binding?.target.kind === "behaviour" && binding.target.given && element !== undefined && !isHanded(component, element.marker);
      return isMarked ? markerParts(out, helpers, component, element, source, "data-o") : binding === undefined ? undefined : [];
    },
    withheld: (spread: Node) => live.flatMap(({ withheld }) => withheld.flatMap(({ at, name }) => (at === spread.getStart() ? [name] : []))),
    unmixed: (opening: JsxTagged) => [...new Set(live.flatMap(({ unmixed }) => unmixed.flatMap(({ at, name }) => (at === opening.getStart() ? [name] : []))))].sort(),
    isBinding: (expression: Node) => bound.some((range) => isAt(expression, range)),
    mark: (marker: number, side: Node) => {
      const component = ownerOf(side);
      const element = component.elements.find((found) => found.marker === marker);
      return element === undefined || isPassed(component, marker) ? undefined : markerParts(out, helpers, component, element, source);
    },
    last: (side: Node) =>
      Math.max(
        ...elementsOf(ownerOf(side)).filter(({ opening }) => side.getStart() <= opening.start && opening.start < side.end).map(({ marker }) => marker),
        ...listsIn(ownerOf(side)).filter(({ site }) => side.getStart() <= site.start && site.start < side.end).map(({ marker }) => marker),
      ),
    late(node: Node): string | undefined {
      const field = fieldAt(node);
      if (field !== undefined) return arrivedTest(field.component, field.mask);
      const component = ownerAt(node);
      if (component === undefined) return undefined;
      const found = [
        ...component.bindings.flatMap(writtenIn),
        ...[...component.conditionals, ...component.projections, ...component.lists].map(({ site, mask }) => ({ range: site, mask })),
      ];
      return arrivedTest(component, found.filter(({ range }) => isAt(node, range)).reduce((all, { mask }) => all | mask, 0));
    },
    isField: (node: Node) => fieldAt(node) !== undefined,
    unfilled(opening: JsxTagged): string | undefined {
      const context = providedContext(opening)?.getText();
      // A provider may stand around the root as well as inside it.
      const component = live.find(({ fn }) => isWithin(fn, rangeOf(opening)));
      const fields = component?.channels.find(({ kind, name }) => kind === "provider" && name === context)?.fields ?? [];
      return component && arrivedTest(component, fields.reduce((all, { mask }) => all | mask, 0));
    },
    moves(opening: JsxTagged): string | undefined {
      const context = providedContext(opening)?.getText();
      const component = live.find(({ fn }) => isWithin(fn, rangeOf(opening)));
      const fields = component?.channels.find(({ kind, name }) => kind === "provider" && name === context)?.fields;
      if (fields === undefined || fields.every(({ mask }) => mask !== 0)) return undefined;
      return fields.filter(({ mask }) => mask !== 0).map(({ name }) => name).join(" ");
    },
    holds: (node: Node) => ownerAt(node)?.holds === true,
    // Only a value that a flush delivers can wait for one.
    fed(opening: JsxTagged) {
      const at = opening.getStart();
      // A function between the tags is a component inside the one that writes it.
      const component = live.filter(({ fed }) => fed.includes(at)).sort((one, other) => one.fn.end - one.fn.start - (other.fn.end - other.fn.start))[0];
      if (component === undefined) return undefined;
      const marker = elementsOf(component).find(({ opening }) => opening.start === at)?.marker ?? (component.core !== undefined && component.root.start === at ? -1 : undefined);
      const passed = [component, ...listsIn(component)].flatMap((list) => list.bindings).filter(({ element, target }) => target.kind === "pass" && element === marker);
      if (passed.length === 0) return undefined;
      const mask = passed.reduce((all, one) => all | one.mask, 0);
      const isField = component.away && component.states.some(({ origin, bit }) => origin === "context" && (mask & (1 << bit)) !== 0);
      const tests = [arrivedTest(component, mask) ?? [], isField ? (component.passive ? "($still || $shown($ctx))" : "$shown($ctx)") : []].flat();
      if (isField) helpers.add("$shown");
      return tests.length === 0 ? "known" : tests.join(" && ");
    },
    markerOf: (marker: number, side: Node) => markerOf(ownerOf(side), marker),
    isMarked: (marker: number, side: Node) => listsIn(ownerOf(side)).some((list) => list.elements.some((element) => element.marker === marker && isFoundByMarker(ownerOf(side), list, marker))),
  };
}

// Entries of a style that are written together stand in the page one by one.
function writtenIn({ target, expression, mask }: Binding): { range: Range; mask: number }[] {
  return target.kind === "style" && target.form === "ordered" ? target.entries.map((entry) => ({ range: entry.value, mask: entry.mask })) : [{ range: expression, mask }];
}

interface Watched {
  statement: Statement;
  names: readonly string[];
  isDeclaration: boolean;
}

const mayRun = (statement: Statement): boolean => {
  let isFound = false;
  walk(statement, (node) => {
    if (isFunctionLikeDeclaration(node)) return false;
    isFound ||= isCallExpression(node) || isNewExpression(node) || isTaggedTemplateExpression(node) || isAwaitExpression(node) || isClassDeclaration(node) || isDeleteExpression(node) || assignmentOf(node) !== undefined;
    return isFound ? false : undefined;
  });
  return isFound;
};

// The statements at the top of a module that the client variant leaves out, each with the names before it whose values the browser may have too.
function watchedIn({ tree, model, isSite = (specifier) => specifier.startsWith(".") }: EmitServerInput): Watched[] {
  const isWhole = model === undefined || !hasVariant(model);
  const isKept = (statement: Statement): boolean => model?.clientScope.some(({ start, end }) => statement.pos <= start && end <= statement.end) === true;
  const runs = tree.statements.filter((statement) => !isImportDeclaration(statement) && !isExportDeclaration(statement) && !isExportAssignment(statement) && !isInterfaceDeclaration(statement) && !isTypeAliasDeclaration(statement) && !isFunctionDeclaration(statement) && !(isExpressionStatement(statement) && isStringLiteral(statement.expression)) && !isKept(statement) && !holdsJsx(statement) && mayRun(statement));
  if (runs.length === 0) return [];
  const runes = new Set(moduleConstants(tree).filter(({ value }) => runeOf(value) !== undefined).map(({ name }) => name));
  // Naming an import that only a component reads would load a module which the build may leave alone.
  const loaded = new Set(tree.statements.filter((statement) => !isImportDeclaration(statement) && !holdsJsx(statement)).flatMap((statement) => identifiersIn(statement).map(({ text }) => text)));
  const imported = valueImports(tree).filter(({ specifier, local }) => loaded.has(local) && isSite(specifier)).map(({ local }) => local);
  const own = isWhole ? [] : tree.statements.filter(isKept);
  // A call that names nothing of the site changes nothing of it.
  const reached = new Set([...imported, ...tree.statements.filter((statement) => !isImportDeclaration(statement)).flatMap(topLevelNames)]);
  const touches = (statement: Statement): boolean => !/\btypeof\s+(window|document)\b/.test(statement.getText()) && identifiersIn(statement).some(({ text }) => reached.has(text) && !topLevelNames(statement).includes(text));
  const hoisted = own.filter(isFunctionDeclaration).flatMap(topLevelNames);
  return runs.filter(touches).map((statement) => ({ statement, names: [...new Set([...imported, ...hoisted, ...own.filter((one) => one.end <= statement.pos).flatMap(topLevelNames)])].filter((name) => !runes.has(name)), isDeclaration: topLevelNames(statement).length > 0 && !changesInPlace(statement) })).filter(({ names }) => names.length > 0);
}

// For each exported value with functions in it, the names at the top of the module that those read, also through functions of the module.
function heldByExports({ tree, isSite = (specifier) => specifier.startsWith(".") }: EmitServerInput): { names: string[]; held: [string, string[]][] } {
  const skipped = new Set([...componentFunctions(tree).keys(), ...cachesIn(tree)]);
  const values = new Map(tree.statements.filter((statement) => !isImportDeclaration(statement)).flatMap((statement) => {
    if (isFunctionDeclaration(statement) || isClassDeclaration(statement)) return topLevelNames(statement).map((name) => [name, statement as Node] as const);
    return isVariableStatement(statement) ? statement.declarationList.declarations.flatMap((one) => (isIdentifier(one.name) ? [[one.name.text, one.initializer ?? one] as const] : [])) : [];
  }));
  const runes = new Set(moduleConstants(tree).filter(({ value }) => runeOf(value) !== undefined).map(({ name }) => name));
  const imported = new Set(valueImports(tree).filter(({ specifier }) => isSite(specifier)).map(({ local }) => local));
  // A text, a number or JSX under `const` is the same for good.
  const isSettled = (statement: Statement): boolean => isVariableStatement(statement) && (statement.declarationList.flags & NodeFlags.Const) !== 0;
  const settled = new Set(tree.statements.filter(isSettled).flatMap((statement) => topLevelNames(statement)).filter((name) => {
    const value = values.get(name);
    return value !== undefined && ((isLiteralInitialiser(value) && !/^[[{]/.test(value.getText())) || unwrapAll(value).getText().startsWith("<"));
  }));
  const functionsIn = (node: Node): Node[] => {
    const found: Node[] = [];
    walk(node, (one) => {
      if (!isFunctionLikeDeclaration(one)) return undefined;
      found.push(one);
      return false;
    });
    return isFunctionLikeDeclaration(node) ? [node] : found;
  };
  const isFunction = (name: string): boolean => {
    const value = values.get(name);
    return value !== undefined && isFunctionLikeDeclaration(value);
  };
  const named = new Map<string, ReadonlySet<string>>();
  const namesIn = (name: string): ReadonlySet<string> => {
    const found = named.get(name) ?? new Set(functionsIn(values.get(name) as Node).flatMap((fn) => identifiersIn(fn).map(({ text }) => text)));
    named.set(name, found);
    return found;
  };
  const readBy = (name: string, seen: Set<string>): string[] =>
    [...namesIn(name)].flatMap((text) => {
      if (seen.has(text) || skipped.has(text) || runes.has(text) || settled.has(text)) return [];
      seen.add(text);
      return isFunction(text) ? readBy(text, seen) : values.has(text) || imported.has(text) ? [text] : [];
    });
  const exported = [...new Set(tree.statements.flatMap((statement) => exportsOf(statement).map(({ local }) => local)))].filter((name) => values.has(name) && !skipped.has(name) && !runes.has(name));
  const held = exported.map((name): [string, string[]] => [name, readBy(name, new Set([name]))]).filter(([, names]) => names.length > 0);
  return { names: [...new Set(held.flatMap(([, names]) => names))], held };
}

export function emitServer(input: EmitServerInput): EmitServerResult {
  const { file, sourceText: source, tree } = input;
  const tags = input.model?.tags ?? [];

  const imports = tree.statements.filter(isImportDeclaration);
  const insertions = new Map<number, string[]>();
  const insert = (at: number, text: string): void => {
    const list = insertions.get(at);
    if (list === undefined) insertions.set(at, [text]);
    else list.push(text);
  };
  const usedBodies = new Set<Node>();

  const components: ComponentFunction[] = [];
  walk(tree, (node) => {
    if (isComponentFunction(node, { pageModule: input.pageModule === true })) components.push(node);
    return undefined;
  });
  const members = input.model?.members ?? [];
  const loose = input.model?.loose ?? [];
  const handlerMembers = input.comparesHandlers === true ? (input.model?.handlerMembers ?? []) : [];
  const objects = objectsNamed(tree, new Set([...members, ...handlerMembers].flatMap(({ names }) => names.map(({ base }) => base))));
  const isWhole = input.model !== undefined && !hasVariant(input.model);
  for (const object of objects) {
    insert(object.getStart(), "$keep(");
    insert(object.end, isWhole ? ", $file)" : ")");
  }
  for (const { end } of openStatements(tree)) insert(end, ";");
  const watching = input.library === true ? [] : watchedIn(input);
  const caches = watching.some(({ isDeclaration }) => isDeclaration) ? cachesIn(tree) : [];
  watching.forEach(({ statement, names, isDeclaration }, at) => {
    const start = statement.getStart();
    const isClosed = source[statement.end - 1] === ";";
    const end = statement.end - (isClosed ? 1 : 0);
    const line = (source.slice(start, end).split("\n")[0] ?? "").trim();
    const text = source.slice(start, end).includes("\n") || line.endsWith("}") ? line : `${line};`;
    const listed = (found: readonly string[]): string => JSON.stringify(found.filter((name) => names.includes(name)));
    insert(start, `$before($file, () => ({ ${names.join(", ")} }), ${at === 0});\n`);
    insert(statement.end, `;$after($file, ${start}, ${end}, ${source.slice(0, start).split("\n").length}, ${literal(text)}, ${isDeclaration}, ${input.model === undefined || !hasVariant(input.model)}, ${listed([...(input.model?.clientHeld ?? []), ...(input.model?.clientReads ?? [])])}, ${listed(caches)});`);
  });
  const headNames = headImportNames(tree);
  const diagnostics: Diagnostic[] = [];
  const inParameter = new Set<Node>();
  const { inTests, outside, outermost } = jsxOutsideComponents(tree, file, new Set(components), diagnostics);
  const notesOutside = input.library === true || (components.length > 0 && imports.length > 0);
  const formsAt = new Map<number, ComponentModel[]>();
  for (const component of input.model?.components ?? []) if (component.live || component.idle) formsAt.set(component.fn.start, [...(formsAt.get(component.fn.start) ?? []), component]);
  const takenOf = (fn: Node): [string, string][] => {
    if (!isComponentFunction(fn, { pageModule: true })) return [];
    const read = (formsAt.get(fn.getStart()) ?? []).flatMap(({ takes }) => takes).flatMap(({ prop, reads: [first] }): [string, string][] => (first === undefined ? [] : [[prop, source.slice(first.range.start, first.range.end)]]));
    return [...new Map([...read, ...handlerProps(fn)])].sort(([one], [other]) => (one < other ? -1 : 1));
  };
  const check = (taken: readonly [string, string][], at: Node, test = ""): string => {
    const name = isComponentFunction(at.parent, { pageModule: true }) ? functionNameOf(at.parent) : undefined;
    return taken.length === 0 ? "" : `, ${test}$takes({ ${taken.map(([prop, text]) => `${propertyKey(prop)}: ${text}`).join(", ")} }, $file, ${at.getStart()}${name === undefined || name.includes("$") ? "" : `, ${literal(name)}`})`;
  };
  const componentAround = (range: Range): Node | undefined => components.filter((fn) => isWithin(rangeOf(fn), range)).sort((one, other) => other.getStart() - one.getStart())[0];
  const readsOf = (call: CallExpression): string => {
    const component = models.find(({ live, fn }) => live && isWithin(fn, rangeOf(call)));
    const shows = component && call.arguments[0] ? shownFields(component, call.arguments[0].getText()) : "";
    return shows === "" ? "" : `, ${literal(shows)}`;
  };
  const memberText = ({ range, names, prop, tag }: GivenMember, inHandler?: HandlerMember): string => {
    const paths = names.map(({ base, keys }) => `[${[base, ...keys.map(literal)].join(", ")}]`);
    const text = [inHandler?.text ?? source.slice(range.start, range.end), tag, prop].map(literal).join(", ");
    return `, [${paths.join(", ")}], $file, ${range.start}, ${range.end}, ${text}${inHandler?.isGiven === false ? ", true" : ""})`;
  };
  const usedText = (fn: Node): string => {
    const { reflects = [] } = formsAt.get(fn.getStart())?.[0] ?? {};
    const taken = takenOf(fn);
    const loose = new Set((formsAt.get(fn.getStart()) ?? []).flatMap(({ unforced }) => unforced));
    const at = isFunctionLikeDeclaration(fn) ? fn.parameters[0] : undefined;
    const called = [...new Set(handlerMembers.filter(({ range }) => componentAround(range) === fn).map((member) => `, $member($ctx, ${member.text}${memberText(member, member)}`))];
    const shows = (input.model?.components ?? []).some((component) => component.fn.start === fn.getStart() && showsLate(component));
    return `$ctx.used($file)${shows ? ", $shows($ctx, $got)" : ""}${called.join("")}${at === undefined ? "" : check(taken.filter(([prop]) => !loose.has(prop)), at)}${at === undefined ? "" : check(taken.filter(([prop]) => loose.has(prop)), at, "$own === undefined || ")}${reflects.length === 0 ? "" : `, $reflects($ctx, ${reflects.join(", ")})`}`;
  };
  // A function written in a component may be called by the build too, which gives it no render context.
  const isInside = (fn: Node): boolean => !isFunctionDeclaration(fn) && components.some(({ body }) => body !== undefined && body !== (fn as ComponentFunction).body && body.getStart() <= fn.getStart() && fn.end <= body.end);
  const placed = new Map([...placedFunctions(tree)].filter(([, name]) => input.named?.includes(name)));
  let resting = false;
  let feeding = false;
  for (const fn of components) {
    const forms = formsAt.get(fn.getStart()) ?? [];
    const still = stillParameter(forms);
    if (still !== "") resting = true;
    const fed = fedParameter(forms);
    if (fed !== "") feeding = true;
    const written = forms.length === 0 ? "$ctx: RenderContext" : parametersOf(forms, `${data(forms.find(({ island }) => island !== "never")?.island)}${still}${fed}`);
    const context = isPlacedFunction(fn) && isInside(fn) ? written.replace("$ctx: RenderContext", "$ctx: RenderContext = $outer") : written;
    const params = fn.parameters;
    const first = params[0];
    if (first?.dotDotDotToken !== undefined) {
      diagnostics.push(
        refusalOf(
          file,
          rangeOf(first),
          "A component with a rest parameter",
          "A component is given one object, its props.",
          `Take the props as one object, \`(props)\`, or by name with the others in a rest element: \`({ title, ...rest })\`.`,
        ),
      );
    } else if (first === undefined) {
      insert(params.pos, `$props: unknown, ${context}`);
    } else if (source[params.pos - 1] === "(") {
      insert(first.end, `, ${context}`);
    } else {
      insert(first.getStart(), "(");
      insert(first.end, `, ${context})`);
    }
    if (first !== undefined) {
      walk(first, (node) => {
        if (runeOf(node) === "$id") {
          diagnostics.push(
            refusalOf(
              file,
              rangeOf(node),
              "A call of `$id()` in the parameter of a component",
              "The id comes from the render of the page, which the component is given after its props.",
              "Take the prop under another name and give it the id in the body: `({ id: given })`, and `const id = given ?? $id();` as the first statement.",
            ),
          );
        }
        if (isJsxElementLike(node)) {
          inParameter.add(node);
          return false;
        }
        return isFunctionLikeDeclaration(node) && !isCalledAtOnce(node) ? false : undefined;
      });
    }
    const body = fn.body;
    if (body === undefined) continue;
    if (!isBlock(body)) {
      usedBodies.add(body);
      continue;
    }
    const open = body.getStart() + 1;
    const statement = body.statements[0];
    const indent = statement === undefined ? undefined : indentBefore(source, statement.getStart());
    insert(open, indent === undefined ? ` ${usedText(fn)};` : `\n${indent}${usedText(fn)};`);
  }

  const lastImport = imports.at(-1);
  if (lastImport === undefined) insert(0, `const $file = ${literal(file)};\n`);
  else insert(lastImport.end, `\nconst $file = ${literal(file)};`);

  const out = createSplice(source);
  const helpers = new Set<string>(objects.size === 0 ? [] : ["$keep"]);
  const models = input.model?.components ?? [];
  const isPicked = ({ picks, split }: ComponentModel): boolean => picks.length > 0 || split !== undefined;
  let shown = models.filter((component) => !isPicked(component));
  let live = liveParts(shown, out, helpers, source, input.model);
  // The forms of a root that holds a tag chosen in the build, by where that root starts.
  const picked = new Map<number, ComponentModel[]>();
  for (const component of models) if (isPicked(component)) picked.set(component.root.start, [...(picked.get(component.root.start) ?? []), component]);
  const first = models.filter((component) => component.form === 0 && (formsAt.get(component.fn.start) ?? []).some(isOwned));
  const bare = first.flatMap((component) => component.bare);
  const unseen = first.flatMap((component) => component.unseen);
  // The forms that no use comes to with something that follows state, where another form has such a use.
  const lost = models.filter((component) => !models.some((other) => other.root.start === component.root.start && isOwned(other)) && (formsAt.get(component.fn.start) ?? []).some(isOwned)).map(({ root }) => root);
  const calls = models.flatMap(({ built }) => built);
  const ids = new Set(models.flatMap(({ captures }) => captures.flatMap(({ id, expression }) => (id === true ? [expression.start] : []))));
  if (ids.size > 0) {
    walk(tree, (node) => {
      if (!ids.has(node.getStart()) || runeOf(node) !== "$id") return undefined;
      let statement: Node = node;
      while (!isVariableStatement(statement)) statement = statement.parent;
      insert(statement.getStart(), `const ${idName(node.getStart())} = $ctx.id(); `);
      return undefined;
    });
  }
  const checked = new Set<Node>();
  const wrapped = new Set<Node>();
  const e: ServerEmit = {
    file,
    out,
    helpers,
    diagnostics,
    headNames,
    tags,
    headTargets: input.rootLayout === true ? headTargets(tree, tags) : [],
    live,
    side: "on",
    treeOf: (path) => (path === file ? tree : input.treeOf(path)),
    emitNode: (node) => emitNode(node),
    givenFor: new Set(),
    stillOf(opening) {
      const name = providedContext(opening);
      if (name === undefined || input.model?.follows.includes(name.getText()) !== true) return undefined;
      // A provider may stand around the root as well as inside it.
      const component = shown.find(({ live, root }) => live && (isWithin(root, rangeOf(opening)) || isWithin(rangeOf(opening.parent), root)));
      const provider = component?.channels.find(({ kind, context }) => kind === "provider" && context === name.getText());
      if (component === undefined || provider === undefined) return "true";
      const arrived = provider.first ? arrivedTest(component, provider.fields.reduce((all, { mask }) => all | mask, 0)) : undefined;
      if (arrived !== undefined) return `!!(${arrived})`;
      return component.passive ? stillTest(component) : undefined;
    },
    functions: new Set(input.model?.functions),
    untold: input.model?.untold ?? [],
  };
  if (models.some((component) => component.live && component.core === undefined)) e.helpers.add("$c");
  if (resting) e.helpers.add("$rests");
  if (feeding) e.helpers.add("$fills");
  if (models.some(showsLate)) e.helpers.add("$shows");
  if (handlerMembers.some(({ range }) => componentAround(range) !== undefined)) e.helpers.add("$member");
  if (components.some((fn) => takenOf(fn).length > 0)) e.helpers.add("$takes");
  if (input.model?.components.some(({ reflects }) => reflects.length > 0)) e.helpers.add("$reflects");
  if (input.model?.components.some(({ island }) => island !== "never")) e.helpers.add("$island");
  const clientOnly = new Set((input.model?.clientOnlyImports ?? []).map((range) => range.start));

  const writeContext = (call: CallExpression): void => {
    const context = input.model?.contexts.find((found) => isAt(call, found.call));
    e.helpers.add("$x");
    out.insert(`$x(${literal(context?.name ?? "")}, ${context?.id ? literal(context.id) : "undefined"}`);
    for (const argument of call.arguments) {
      out.insert(", ");
      emitNode(argument);
    }
    out.insert(")");
  };

  const lateDerived = (argument: Node): string | undefined => {
    for (const component of input.model?.components ?? []) {
      const found = component.derived.find(({ expression }) => isAt(argument, expression));
      const mask = found?.mask ?? 0;
      const test = component.live ? arrivedTest(component, mask) : undefined;
      if (test === undefined) continue;
      if (test !== "$got") return test;
      const late = mask & lateMask(component);
      const tests = [...new Set(component.built.filter(({ mask }) => (late & ~mask) === 0).map(({ test }) => test))];
      return tests.length === 0 ? "$got" : `($got || ${tests.join(" || ")})`;
    }
    return undefined;
  };

  const writeLate = (argument: Node, name: Node, late: string): void => {
    out.insert(`${late} ? `);
    emitNode(argument);
    out.insert(` : ${isIdentifier(name) ? "null" : "[]"}`);
  };

  const emitFirst = (argument: Node): void => {
    const waits = input.model?.components.some(({ starts }) => starts.some(({ initialiser }) => isAt(argument, initialiser))) === true;
    if (waits) out.insert("$got ? ");
    emitNode(argument);
    if (waits) out.insert(" : undefined");
  };

  const emitInParameter = (node: Parameters<typeof emitTop>[1]): void => {
    e.readsContext = false;
    emitTop(e, node, false);
    if (!e.readsContext) return;
    diagnostics.push(
      refusalOf(
        file,
        rangeOf(node),
        "JSX in the parameter of a component, with an address, a spread, a `use` or `$id()` in it,",
        "That needs the render of the page, which the component is given after its props.",
        "Take the prop under another name and give it the JSX in the body: `({ link: given })`, and `const link = given ?? <a href=\"/\">Home</a>;` as the first statement. A component may stay there: `({ link = <Home /> })`.",
      ),
    );
  };

  const plain = (node: Node): (() => void) | undefined => {
    if (isJsxElementLike(node)) {
      if (inParameter.has(node)) return () => emitInParameter(node);
      if (!inTests.has(node)) return () => emitTop(e, node, outside.has(node), notesOutside && outermost.has(node));
      return () => {
        e.helpers.add("$j");
        out.insert(`$j(${awaits(node) ? "async " : ""}($ctx: RenderContext) => `);
        emitJsx(e, node);
        out.insert(")");
      };
    }
    const rune = runeOf(node);
    if (rune === "$id") {
      if (ids.has(node.getStart())) return () => out.insert(idName(node.getStart()));
      return () => {
        e.readsContext = true;
        out.insert("$ctx.id()");
      };
    }
    if ((rune === "$state" || rune === "$derived") && isCallExpression(node) && isIdentifier(node.expression)) {
      const argument = node.arguments[0];
      const late = argument === undefined || rune !== "$derived" ? undefined : lateDerived(argument);
      if (argument !== undefined && late !== undefined) {
        return () => writeLate(argument, isVariableDeclaration(node.parent) ? node.parent.name : node, late);
      }
      return () => (argument === undefined ? out.insert("undefined") : emitFirst(argument));
    }
    if (rune === "$resource" && isCallExpression(node)) {
      const initial = initialOf(node);
      return () => {
        out.insert("{ value: ");
        if (initial === undefined) out.insert("undefined");
        else emitFirst(initial);
        out.insert(", loading: false, error: undefined, refresh() {} }");
      };
    }
    if (rune === "$context" && isCallExpression(node)) return () => writeContext(node);
    if (rune === "$use" && isCallExpression(node)) {
      return () => {
        e.helpers.add("$get");
        out.insert("$get($ctx, ");
        for (const argument of node.arguments) emitNode(argument);
        out.insert(`, $file, ${node.getStart()}, ${node.end}, ${positionOf(node)}${readsOf(node)})`);
      };
    }
    if (rune === "$store" && isCallExpression(node)) {
      const { expression } = node;
      return () => {
        e.helpers.add("$store");
        out.insert("$store");
        emitRange(expression.end, node.end, node);
      };
    }
    if (rune === "$ref") return () => out.insert("undefined");
    if (isExpressionStatement(node) && lifecycleRunes.has(runeOf(node.expression))) return () => {};
    if (isImportDeclaration(node) && clientOnly.has(node.getStart())) return () => {};
    return undefined;
  };

  const emitPlain = (node: Node): void => {
    const run = plain(node);
    if (run === undefined) emitRange(node.getStart(), node.end, node);
    else run();
  };

  const bindingInBranch = (node: Node): (() => void) | undefined => {
    if (live?.isBinding(node) !== true && live?.isField(node) !== true) return undefined;
    const isItemless = !isFunctionLikeDeclaration(unwrap(node)) && readsItem(e, node);
    const called = isItemless ? undefined : live.calledAt(node);
    if (called === true) return undefined;
    const wanted = called === undefined ? "" : ` || ${called}`;
    const isSettled = live.isField(node) && !waitsForSide(node);
    const guard = isSettled ? live.late(node) : guardOf(e, node);
    if ((isSettled || e.side !== "off") && guard === undefined) return undefined;
    const label = isShorthandPropertyAssignment(node) ? `${node.name.getText()}: ` : "";
    const isOff = e.side === "off" && !isSettled;
    if (isOff && wanted === "") return () => out.insert(`${label}null`);
    return () => {
      out.insert(`${label}${isOff ? "false" : guard}${wanted} ? `);
      emitPlain(node);
      out.insert(isVariableDeclaration(node.parent) && !isIdentifier(node.parent.name) ? " : {}" : " : null");
      const mark = live?.behaviourAt(node);
      const late = mark === undefined ? undefined : live?.late(node);
      if (late !== undefined) out.insert(`, $load, ${late}`);
      mark?.forEach((piece, index) => {
        out.insert(index === 0 ? ", " : " + ");
        if (typeof piece === "string") out.insert(literal(piece));
        else piece();
      });
    };
  };

  const inForm = (component: ComponentModel, node: Node): void => {
    const before = { live, shown, tags: e.tags };
    shown = [component];
    live = liveParts(shown, out, helpers, source, input.model);
    const element = new Map(component.picks.filter(({ key }) => !key.includes("#")).map(({ tag, key }) => [tag, [key]]));
    e.live = live;
    e.tags = e.tags.map((use) => {
      const found = isWithin(component.fn, { start: use.opening, end: use.opening }) ? component.picks.find(({ tag }) => use.tag === tag) : undefined;
      return found === undefined ? use : { ...use, names: element.get(found.tag) };
    });
    emitNode(node);
    live = before.live;
    shown = before.shown;
    e.live = live;
    e.tags = before.tags;
  };

  const writeForms = (node: Node, forms: readonly ComponentModel[]): void => {
    const own = forms.filter(({ split }) => split?.own === true);
    const [first] = own;
    if (first?.split === undefined) {
      writePicked(node, forms);
      return;
    }
    // With a `load` it has the element that the page gives it, or none, which the build refuses.
    out.insert(`($load === undefined && (${first.split.when}) ? `);
    writePicked(node, own);
    out.insert(" : ");
    writePicked(node, forms.filter((form) => !own.includes(form)));
    out.insert(")");
  };

  const writePicked = (node: Node, forms: readonly ComponentModel[]): void => {
    if (forms[0]?.picks.length === 0) {
      inForm(forms[0], node);
      return;
    }
    e.helpers.add("$which");
    const calls = (forms[0]?.picks ?? []).map(({ tag }, index) => {
      const keys = [...new Set(forms.map(({ picks }) => picks[index]?.key ?? ""))];
      const test = forms.map(({ picks }) => picks[index]?.test).find((one) => one !== undefined);
      const held = test === undefined ? pickText(node, tag) : test === "given" ? `${pickText(node, tag)} || ""` : `typeof ${pickText(node, tag)} === "function" ? ${pickText(node, tag)} : ""`;
      const called = jsxOpenings(node).find((opening) => calledTags.has(opening) && jsxTagName(opening) === tag);
      const call = called === undefined ? "" : `, [${literal(forms[0]?.name ?? "")}, ${literal(tag)}, ${called.getStart()}, ${called.end}]`;
      return { keys, text: `$which(${held}, [${keys.map(literal).join(", ")}], $file, ${positionOf(node)}${call})` };
    });
    // The first test of several forms refuses a value that none of them has, unless a second tag stands behind it.
    const first = forms.length > 1 && calls.length === 1 ? [] : calls;
    out.insert(`(${first.map(({ text }) => `${text}, `).join("")}`);
    // Of two tags, each may hold a value that is known and that no use was seen to give beside the other.
    const isOpen = calls.length > 1 && forms.length < calls.reduce((all, { keys }) => all * keys.length, 1);
    forms.forEach((form, at) => {
      const isTested = isOpen || at < forms.length - 1;
      if (isTested) out.insert(`${form.picks.map(({ key }, index) => `${calls[index]?.text} === ${calls[index]?.keys.indexOf(key)}`).join(" && ")} ? `);
      inForm(form, node);
      if (isTested) out.insert(" : ");
    });
    if (isOpen) {
      e.helpers.add("$apart");
      out.insert(`$apart({ ${(forms[0]?.picks ?? []).map(({ tag }) => `${literal(tag)}: ${pickText(node, tag)}`).join(", ")} }, $file, ${positionOf(node)})`);
    }
    out.insert(")");
  };

  const once = (node: Node, write: () => void): (() => void) | undefined => {
    if (wrapped.has(node)) return undefined;
    return () => {
      wrapped.add(node);
      write();
      wrapped.delete(node);
    };
  };

  const tagText = (node: Node): string => (/^[a-z]/.test(node.getText()) ? literal(node.getText()) : node.getText());

  // The tag of an element that a component adds to, with what that element has where it is a default. An element is no function and no text where its type is asked for.
  const writeTag = (node: Node, { whole, attributes, given }: { whole: Node; attributes: readonly Node[]; given?: true }): void => {
    if (attributes.length === 0 && given !== true && /^[a-z]/.test(node.getText())) {
      out.insert(tagText(node), node.getStart());
      return;
    }
    e.helpers.add("$spare");
    const written = jsxOpenings(whole)[0]?.attributes.properties.filter(isJsxAttribute) ?? [];
    const links = written.flatMap((attribute) => (["href", "src"].includes(jsxAttributeName(attribute)) ? [`${jsxAttributeName(attribute)}: ${attribute.getStart()}`] : []));
    const places = links.length === 0 ? "" : `, { file: $file, at: { ${links.join(", ")} } }`;
    out.insert(`$spare(${tagText(node)}${attributes.length > 0 ? ", {" : places === "" ? ")" : `, {}${places})`}`);
    if (attributes.length === 0) return;
    attributes.forEach((attribute, index) => {
      out.insert(index === 0 ? " " : ", ");
      if (isJsxAttribute(attribute)) {
        out.insert(`${propertyKey(jsxAttributeName(attribute))}: `);
        const { initializer } = attribute;
        if (initializer === undefined) out.insert("true");
        else if (isStringLiteral(initializer)) out.insert(literal(decodeReferences(initializer.text)));
        else emitNode((initializer as unknown as { expression: Node }).expression);
      } else {
        out.insert("...");
        emitNode((attribute as unknown as { expression: Node }).expression);
      }
    });
    out.insert(` }${places})`);
  };

  // A tag that is chosen in the build, as an expression.
  const pickText = (node: Node, tag: string): string => {
    const opening = jsxOpenings(node).find((found) => slotUses.has(found) && jsxTagName(found) === tag);
    const value = opening === undefined ? undefined : unwrapAll(slotUses.get(opening)?.value as Node);
    if (value === undefined) return tag;
    if (!isBinaryExpression(value)) return elementTags.has(value) ? tagText(value) : value.getText();
    const right = unwrapAll(value.right);
    return `(${value.left.getText()} ${value.operatorToken.getText()} ${elementTags.has(right) ? tagText(right) : right.getText()})`;
  };

  const rewriteOf = (node: Node): (() => void) | undefined => {
    const given = elementTags.get(node);
    if (given !== undefined) return () => writeTag(node, given);
    if (!checked.has(node) && lost.some((root) => isAt(node, root))) {
      return () => {
        checked.add(node);
        e.helpers.add("$lost");
        out.insert(`($lost($own, $file, ${positionOf(node)}), `);
        emitNode(node);
        out.insert(")");
      };
    }
    const built = checked.has(node) ? undefined : calls.find(({ call }) => isAt(node, call));
    if (built !== undefined) {
      return () => {
        checked.add(node);
        const tests = [...(built.owned ? ["!$own"] : []), ...built.contexts.map((context) => `$rests($ctx, ${context})`)];
        if (tests.length > 0) out.insert(`(${tests.join(" && ")} ? `);
        emitNode(node);
        if (tests.length === 0) return;
        e.helpers.add("$both");
        if (built.contexts.length > 0) e.helpers.add("$rests");
        out.insert(` : $both($ctx, $file, ${node.getStart()}, ${node.end}, ${literal(built.prop)}, ${literal(built.given.join("`, `"))}))`);
      };
    }
    const { parent } = node;
    const late = parent !== undefined && isVariableDeclaration(parent) && parent.initializer === node ? lateDerived(node) : undefined;
    if (parent !== undefined && isVariableDeclaration(parent) && late !== undefined) {
      const run = once(node, () => writeLate(node, parent.name, late));
      if (run !== undefined) return run;
    }
    const forms = picked.get(node.getStart());
    if (forms !== undefined && isAt(node, (forms[0] as ComponentModel).root)) {
      const run = once(node, () => writeForms(node, forms));
      if (run !== undefined) return run;
    }
    const name = placed.get(node);
    if (name !== undefined) {
      const run = once(node, () => {
        const isDeclared = isFunctionDeclaration(node);
        const key = literal(`${file}#${name}`);
        e.helpers.add("$named");
        if (!isDeclared) out.insert(isInside(node) ? "(($outer: RenderContext) => $named(" : "$named(");
        // A function in the blank row of a list is a component of its own, which gets its values from the one that calls it.
        const outer = { skeleton: e.skeleton, side: e.side, itemless: e.itemless };
        Object.assign(e, { skeleton: undefined, side: undefined, itemless: undefined });
        emitNode(node);
        Object.assign(e, outer);
        out.insert(isDeclared ? ` $named(${node.name?.text}, ${key});` : isInside(node) ? `, ${key}))($ctx)` : `, ${key})`);
      });
      if (run !== undefined) return run;
    }
    const never = unseen.find(({ range }) => isAt(node, range));
    if (never !== undefined) {
      const run = once(node, () => {
        e.helpers.add("$which");
        out.insert(`(${never.tags.map((tag) => `$which(${pickText(node, tag)}, [""], $file, ${positionOf(node)}), `).join("")}`);
        emitNode(node);
        out.insert(")");
      });
      if (run !== undefined) return run;
    }
    const nothing = bare.find(({ range }) => isAt(node, range));
    if (nothing !== undefined) {
      const run = once(node, () => {
        e.helpers.add("$bare");
        out.insert(`${nothing.empty ? "return " : ""}$bare($own, `);
        if (nothing.empty) out.insert("undefined");
        else emitNode(node);
        out.insert(`${nothing.guard ? ', "guard"' : ""})${nothing.empty ? ";" : ""}`);
      });
      if (run !== undefined) return run;
    }
    if (e.givenFor.has(node)) return () => out.insert("$given");
    const conditional = live?.branch(node);
    if (conditional !== undefined) return () => writeRowBranch(e, node, conditional);
    const binding = bindingInBranch(node);
    if (binding !== undefined) return binding;
    const member = members.find(({ range }) => isAt(node, range));
    if (member !== undefined) return () => writeMember(node, member);
    const held = loose.find(({ range }) => isAt(node, range));
    const run = held === undefined ? undefined : once(node, () => {
      e.helpers.add("$loose");
      out.insert(`$loose(${reportsTo(e)}, `);
      emitNode(node);
      const given = { props: held.props, tag: held.tag, spread: held.spread, base: held.base, own: held.own };
      out.insert(`, ${held.spread ? "undefined" : held.base}, ${JSON.stringify(given)}, $file, ${node.getStart()}, ${node.end})`);
    });
    if (run !== undefined) return run;
    if (!usedBodies.has(node)) return plain(node);
    return () => {
      out.insert(`(${usedText(node.parent)}, `);
      emitPlain(node);
      out.insert(")");
    };
  };

  const writeMember = (node: Node, member: GivenMember): void => {
    e.helpers.add("$member");
    if (isShorthandPropertyAssignment(node)) out.insert(`${node.getText()}: `);
    out.insert(`$member(${reportsTo(e)}, `);
    out.copy(node.getStart(), node.end);
    out.insert(memberText(member));
  };

  const emitNode = (node: Node): void => {
    const run = rewriteOf(node);
    if (run === undefined) emitRange(node.getStart(), node.end, node);
    else run();
  };

  const emitRange = (start: number, end: number, root: Node): void => {
    const events: { start: number; end: number; run: () => void }[] = [];
    walk(root, (node) => {
      if (node === root) return undefined;
      const run = rewriteOf(node);
      if (run === undefined) return undefined;
      const { whole } = elementTags.get(node) ?? { whole: node };
      events.push({ start: whole.getStart(), end: whole.end, run });
      return false;
    });
    for (const [at, texts] of insertions) {
      if (at < start || at >= end) continue;
      if (events.some((event) => event.start < at && at < event.end)) continue;
      for (const text of texts) events.push({ start: at, end: at, run: () => out.insert(text) });
    }
    events.sort((a, b) => a.start - b.start || a.end - a.start - (b.end - b.start));
    let cursor = start;
    for (const event of events) {
      out.copy(cursor, event.start);
      event.run();
      cursor = event.end;
    }
    out.copy(cursor, end);
  };

  emitRange(0, source.length, tree);
  for (const text of insertions.get(source.length) ?? []) out.insert(text);
  if (watching.length > 0) for (const helper of ["$after", "$before"]) e.helpers.add(helper);
  const declared = componentFunctions(tree);
  for (const name of [...(input.named ?? [])].filter((name) => declared.has(name) && ![...placed.values()].includes(name)).sort()) {
    e.helpers.add("$named");
    out.insert(`\n$named(${name}, ${literal(`${file}#${name}`)});`);
  }
  if (isWhole && objects.size > 0) {
    e.helpers.add("$kept");
    out.insert("\n$kept($file);");
  }
  const read = input.library === true ? [] : valueImports(tree).filter(({ local, specifier }) => input.model?.clientReads.includes(local) && (input.isSite ?? ((one) => one.startsWith(".")))(specifier)).map(({ local }) => local);
  const text = read.length === 0 ? "" : out.finish().text;
  const kept = read.filter((name) => new RegExp(`(?<![\\w$.])${name.replaceAll("$", "\\$")}(?![\\w$])`).test(text.slice(imports.at(-1)?.end ?? 0)));
  if (kept.length > 0) {
    e.helpers.add("$reads");
    out.insert(`\n$reads($file, () => ({ ${kept.join(", ")} }));`);
  }
  const { names: cells, held: holding } = input.library === true ? { names: [], held: [] } : heldByExports(input);
  if (holding.length > 0) {
    e.helpers.add("$holds");
    out.insert(`\n$holds({ ${cells.map((name) => `${name}: () => ${name}`).join(", ")} }, [${holding.map(([name, read]) => `[${name}, ${JSON.stringify(read)}]`).join(", ")}]);`);
  }
  const body = out.finish();

  const names = [...e.helpers].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  if (components.length > 0 || inTests.size > 0) names.push("type RenderContext");
  const header = names.length === 0 ? "" : `import { ${names.join(", ")} } from "statosphere/render";\n`;
  return {
    code: header + body.text,
    notes: notesOutside && outermost.size > 0,
    ranges: body.ranges.map((range) => ({ ...range, outputStart: range.outputStart + header.length })),
    diagnostics: e.diagnostics,
  };
}
