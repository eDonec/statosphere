import type { Written } from "../plugin-modules.ts";
import type { Diagnostic, DiagnosticDefinition } from "../diagnostics/index.ts";
import ss1900 from "../diagnostics/ss1900.ts";
import {
  madeNodes,
  isInterfaceDeclaration,
  isTypeAliasDeclaration,
  type ComponentFunction,
  declaredNames,
  type Expression,
  handlerIn,
  isHandlerName,
  isExportAssignment,
  isFunctionDeclaration,
  isJsxAttribute,
  isParenthesizedExpression,
  isPlacedFunction,
  isVariableDeclaration,
  type JsxAttribute,
  type JsxElement,
  type JsxExpression,
  type JsxSelfClosingElement,
  type JsxSpreadAttribute,
  type Identifier,
  type JsxTagged,
  jsxTagName,
  jsxAttributeName,
  type Node,
  type ReturnStatement,
  type SourceFile,
  type Statement,
  openStatements,
  type VariableDeclaration,
  hiding,
  walk,
  valueImports,
  namespaceImports,
} from "../ts/nodes.ts";
import { callOf } from "../ts/calls.ts";
import type { LeftOut, LooseGiven } from "./model.ts";
import type { Queries, Type } from "../ts/queries.ts";
import type { SourceRoot } from "../source-packages.ts";
import type { Session } from "../ts/session.ts";
import { type BranchForm, setConditionals } from "./branches.ts";
import { checkReserved, checkStyleNames, findBindings, setShapes } from "./bindings.ts";
import { buildCaptures, type CapturedFields, checkCalledAround, checkCaptureTypes, checkPlaced, findClientJsx, type NameInfo, type Names, reachStores, resolveNames, setIslands } from "./captures.ts";
import { candidates, classify, setInlined } from "./classify.ts";
import { checkReturned, findComponents, findHeadless, renderedNodes, setNested } from "./components.ts";
import { readContexts } from "./context.ts";
import { type Facts, functionPaths, type SharedFact, isFollowed, type ComponentFact } from "./facts.ts";
import { delegateLoops, findGiven, findHandlers, refuseUnfollowed, givenInRows, keptByBuild, membersGiven, membersInHandlers, noteUntold, objectsGiven, toldBy, unfollowedIn } from "./events.ts";
import { checkControls, findControls } from "./controls.ts";
import { isInFailedCall, spreadFailure } from "./failed.ts";
import type { Heard } from "./heard.ts";
import { findLifecycle, type LifecycleSyntax, readLifecycle } from "./effects.ts";
import { planFlush } from "./flush.ts";
import { problemsOf } from "../ts/elements.ts";
import { checkLiveProps, checkPassed, explainFollowed, type HeldProps, keepLiveProps, passedTo, type PassSyntax, readLiveProps, resolveProps, setPassive } from "./live-props.ts";
import { mayBeFresh, setFresh, refuseLateFirsts, type FieldWork, type ChannelWork, readConsumers, resolveShared, sharedNames } from "./shared.ts";
import { readStores } from "./stores.ts";
import { setIds } from "./ids.ts";
import { type ClientListForm, type ClientListWork, type ListForm, setKeyFixes, setProjections } from "./lists.ts";
import { checkLoad } from "./load.ts";
import { numberMarkers } from "./markers.ts";
import type {
  Assignment,
  Binding,
  BuiltCall,
  Capture,
  ClientBody,
  ClientFunction,
  ComponentModel,
  Controls,
  Conditional,
  Core,
  ContextModel,
  DerivedConstant,
  Effect,
  FlushPlan,
  Given,
  Handler,
  Island,
  MarkedElement,
  ModuleModel,
  Projection,
  Range,
  Received,
  Ref,
  RowPart,
  Run,
  Wait,
  StateVariable,
  StoreModel,
  SplitRoot,
  TagPick,
  TagUse,
  Taken,
} from "./model.ts";
import { formName, type HeldValues } from "./forms.ts";
import { markOutdone, refuseLost, refuseLostChildren } from "./lost.ts";
import type { ContextMoves, Followed, Lost } from "./passes.ts";
import type { Place, Places } from "./places.ts";
import { failReact, findReact } from "./react.ts";
import { placeRefs, placeStaticRefs, readRefs } from "./refs.ts";
import { resolveMembers, type ResourceWork } from "./resource.ts";
import { findRuns } from "./runs.ts";
import { checkSpreads, refuseHeadSpreads } from "./spreads.ts";
import { checkState, checkStateCount, readState } from "./state.ts";
import { checkLiveTags, findTags, isHostElement, nodesTypesStepMayAsk } from "./tags.ts";
import { bitsOf } from "./unarrived.ts";

export interface AnalyseInput {
  file: string;
  root: string;
  srcDir: SourceRoot;
  tree: SourceFile;
  session: Session;
  queries: Queries;
  pageModule: boolean;
  rootLayout?: boolean;
  ids?: ReadonlyMap<string, string>;
  dev?: boolean;
  facts?: ReadonlyMap<string, Facts>;
  part?: string;
  followed?: Followed;
  places?: Places;
  // The name that the maps over the site have for the file, where it is not `file`.
  path?: string;
  // What the site's providers do to the contexts of this module.
  contexts?: ReadonlyMap<string, ContextMoves> | undefined;
  // What `places` says of a row variant, which is analysed on its own.
  hideable?: boolean;
  filled?: boolean;
  heard?: Heard;
  // The values of the tags of each component that the build chooses, as the whole site gives them.
  tags?: ReadonlyMap<string, TagValues> | undefined;
  lost?: readonly Lost[] | undefined;
}

export type TagValues = HeldValues<{ element: string } | { fact: ComponentFact }>;

export interface Analysis {
  source: string;
  model: ModuleModel;
  diagnostics: readonly Diagnostic[];
  facts?: AnalyseInput["facts"];
  written?: Written;
}

export type HostElement = JsxElement | JsxSelfClosingElement;

export interface BodyFunction {
  name: string;
  statement: Statement;
  fn: Node;
  declaration: Node;
  client: boolean;
  reads: number;
  assigns: number;
  run: number;
  settles: boolean;
  follows: boolean;
  calls: Set<BodyFunction>;
}

export interface RefWork extends Ref {
  elements: number[];
  reads: { range: Range; shorthand: boolean }[];
  declaration: VariableDeclaration;
  placed: { attribute: JsxAttribute; element: Node }[];
}

export type Own =
  | { kind: "state"; state: StateVariable }
  | { kind: "derived"; derived: DerivedConstant; initialiser: Node }
  | { kind: "ref"; ref: RefWork }
  | { kind: "function"; fn: BodyFunction }
  | { kind: "given"; taken: TakenWork }
  | { kind: "resource" | "refresh"; resource: ResourceWork }
  | { kind: "failed" };

export type TakenWork = Taken & { reads: { range: Range; shorthand: boolean }[] };

export interface PassedSyntax {
  element: Node;
  reads: number;
  pass: PassSyntax;
  held: HeldProps;
  inRow: ClientListForm | undefined;
}

export interface GivenSyntax {
  attribute: JsxAttribute;
  element: Node;
  value: Node;
}

// A field of a provider's value that is no `$state`: the browser computes it when a consumer reads it.
export interface ProvidedSyntax {
  // Whether each read gives the same value while nothing changes.
  kept?: boolean;
  called?: boolean;
  value: Node;
  field: FieldWork;
}

export interface HandlerSyntax {
  attribute: JsxAttribute;
  element: HostElement;
  value: Expression | undefined;
}

export interface BindingSyntax {
  expression: JsxExpression;
  element: Node;
  reads: number;
  value?: Node;
  parts?: readonly Node[] | undefined;
  // The side of the text that is no call of the build, and what the build chooses by.
  rest?: Node;
  written?: { test: Node; side: "yes" | "no" };
  branch?: BranchForm | undefined;
  list?: ListForm | undefined;
  clientList?: ClientListForm;
  inRow?: ClientListForm;
  key?: true;
  part?: PartWork;
  bare?: true;
  control?: boolean;
  pass?: PassSyntax;
}

// What a handler or a binding of the model was written as: a spread of the props stands for one of each name it holds.
export type HandlerOrigin = Pick<HandlerSyntax, "element"> & { attribute: JsxAttribute | JsxSpreadAttribute };
export type BindingOrigin = Omit<BindingSyntax, "expression"> & { expression: JsxExpression | JsxSpreadAttribute };

export type PartWork = { -readonly [Key in keyof RowPart]: RowPart[Key] };

export interface ComponentSyntax {
  makes: readonly string[];
  returns: ReturnStatement[];
  returned: Node | undefined;
  rootElement: HostElement | undefined;
  // It has a template of its own only for what a static component gives back.
  apart: boolean;
  initials: Map<StateVariable, Node>;
  // What a prop or a field that follows state is given, with the words for its place.
  passed: Map<Node, string>;
  // States whose first value may be worked out in the browser, once a parent has given what it reads.
  waiting: Set<StateVariable>;
  derivedCalls: Map<DerivedConstant, { arguments: readonly Node[] }>;
  own: Map<number, Own>;
  bodyFunctions: BodyFunction[];
  handlers: HandlerSyntax[];
  gives: GivenSyntax[];
  provided: ProvidedSyntax[];
  // Functions that stand only in fields which nothing on the site reads.
  unread: Set<Node>;
  givenFor: Map<Given, Node>;
  lifecycle: LifecycleSyntax[];
  bindings: BindingSyntax[];
  passes: PassedSyntax[];
  // The rows of a projection whose component may set `hidden` too.
  hiding: Set<Node>;
  handlerFor: Map<Handler, HandlerOrigin>;
  bindingFor: Map<Binding, BindingOrigin>;
  captureNodes: Map<Capture, Node>;
  captureElements: Map<Capture, Node>;
  captureFields: Map<Capture, CapturedFields>;
  captureNarrowed: Map<Capture, readonly Node[]>;
  unbounded: boolean;
  loopIndex: Map<Node, { name: string; reads: Range[] }>;
  marked: Map<Node, number>;
  direct: Set<Handler>;
  consumers: Map<number, string>;
  // Of `consumers`, the names that a pattern takes.
  // Each `$use(Name).field…` that follows, with the field.
  fieldUses: Map<Node, string>;
  picked: Map<number, { field: string; fallback: string | undefined }>;
  failed: Set<Node>;
}

export interface ComponentWork {
  name: string;
  exportName: string | undefined;
  fn: ComponentFunction;
  live: boolean;
  id: string;
  island: Island;
  dev: boolean;
  removable: boolean;
  nested: boolean;
  hosts: boolean;
  mayHold: boolean;
  root: Range;
  rootHtml: boolean;
  states: StateVariable[];
  derived: DerivedConstant[];
  loopConstants: DerivedConstant[];
  clientFunctions: ClientFunction[];
  elements: MarkedElement[];
  conditionals: Conditional[];
  projections: Projection[];
  lists: ClientListWork[];
  bindings: Binding[];
  handlers: Handler[];
  captures: Capture[];
  assignments: Assignment[];
  runs: Run[];
  waits: Wait[];
  refs: RefWork[];
  resources: ResourceWork[];
  effects: Effect[];
  clients: ClientBody[];
  controls: Controls;
  first: number;
  flush: FlushPlan;
  receives: Received[];
  unmixed: { at: number; name: string }[];
  withheld: { at: number; name: string }[];
  takes: TakenWork[];
  unforced: readonly string[];
  built: BuiltCall[];
  gives: Given[];
  passive: boolean;
  holding: boolean;
  core: Core | undefined;
  rootless: boolean;
  again: boolean;
  link: boolean;
  inner: boolean;
  late: boolean;
  unfed: boolean;
  away: boolean;
  deep: boolean;
  holds: boolean;
  hideable: boolean;
  filled: boolean;
  heard: Heard;
  form: number;
  variant: string;
  forms: number;
  picks: TagPick[];
  rowless?: readonly string[];
  facts: ReadonlyMap<string, ComponentFact>;
  split: SplitRoot | undefined;
  chosen: boolean;
  idle: boolean;
  bare: { range: Range; guard: boolean; empty: boolean }[];
  unseen: { range: Range; tags: readonly string[] }[];
  place: Place | undefined;
  ends: boolean;
  starts: StateVariable[];
  fed: number[];
  mixed: boolean;
  inRows: boolean;
  row: boolean;
  reflects: readonly string[];
  channels: ChannelWork[];
  syntax: ComponentSyntax;
}

export interface ModuleWork {
  clientImports: Range[];
  clientReads: string[];
  types: Range[];
  clientScope: Range[];
  clientExports: Range[][];
  leftOut: LeftOut[];
  clientOnlyImports: Range[];
  stores: StoreModel[];
  contexts: ContextModel[];
}

export interface Work {
  input: AnalyseInput;
  // The form that this pass compiles, or the last one of a component with fewer, and what it leaves out.
  form: number;
  hidden: Set<Node>;
  // The props that a use gives where it gets the form of a component that this pass compiles.
  needs: Map<Node, readonly string[]>;
  // The functions that a form is made for, by the prop that gives each.
  makers: Map<ComponentFunction, Map<string, string>>;
  // Where the plain constants start that follow a live prop, and so are compiled as `$derived`. A pass that finds one more is run again.
  derive: Set<number>;
  // The places of values whose type says that they are functions, for the next pass.
  callable: Set<number>;
  // The components with more than 31 states, where those that never change are one of them.
  crowded: Set<number>;
  tags: readonly TagUse[];
  fetched: { generation: number; types: ReadonlyMap<Node, Type> } | undefined;
  // Of the values in styles that may be written alone after a fixed entry, those that are there each time.
  always: { generation: number; values: ReadonlySet<Node> } | undefined;
  components: ComponentWork[];
  shared: ReadonlyMap<string, SharedFact>;
  functions: ReadonlySet<string>;
  untold: readonly number[];
  loose: readonly LooseGiven[];
  refAttributes: { attribute: JsxAttribute; value: Node }[];
  diagnostics: Diagnostic[];
  failed: Failed;
  keyless: { diagnostic: Diagnostic; tag: string; item: Node | undefined; fields: readonly Identifier[] }[];
  module: ModuleWork;
}

// What an error leaves unknown outside the components, so that later stages do not report it again.
export interface Failed {
  names: Set<string>;
  tags: Set<number>;
  calls: Node[];
  refs: Set<string>;
}

export const noFailures = (): Failed => ({ names: new Set(), tags: new Set(), calls: [], refs: new Set() });

export function rangeOf(node: Node): Range {
  return { start: node.getStart(), end: node.end };
}

export const isWithin = (outer: Range, inner: Range): boolean => outer.start <= inner.start && inner.end <= outer.end;

// A second message on the same value says nothing that helps.
export const isRefusedIn = (work: Work, node: Node): boolean => work.diagnostics.some((one) => one.severity === "error" && one.file === work.input.file && isWithin(rangeOf(node), one));

export function contains(outer: Node, inner: Node): boolean {
  return outer.getStart() <= inner.getStart() && inner.end <= outer.end;
}

// Leaves the node or component whose error is reported. `attempt` catches it where the next one starts.
class Refusal extends Error {}

export function attempt<T>(step: () => T): T | undefined {
  try {
    return step();
  } catch (error) {
    if (error instanceof Refusal) return undefined;
    throw error;
  }
}

export const guarded =
  (visit: (node: Node) => boolean | undefined) =>
  (node: Node): boolean | undefined =>
    attempt(() => visit(node));

// A stage after an error works on a model with holes in it, so what it throws then is dropped: the error is reported already.
function stage(work: Work, step: () => void): void {
  const generation = work.input.session.generation();
  try {
    attempt(step);
  } catch (error) {
    if (!hasErrors(work) || work.input.session.generation() !== generation) throw error;
  }
}

export const refusalOf = (file: string, at: Range, what: string, why: string, fix: string): Diagnostic => ({
  code: ss1900.code,
  severity: ss1900.severity,
  file,
  start: at.start,
  end: at.end,
  message: ss1900.message(what, why, fix),
  fix,
});

// Reports a form that is not compiled and goes on. `refuse` also leaves the node.
export function reportForm(work: Work, node: Node, what: string, why: string, fix: string, file: string = work.input.file): void {
  if (file === work.input.file && isInFailedCall(work, node)) return;
  add(work, refusalOf(file, rangeOf(node), what, why, fix));
}

// The components whose root element is known. One without has an error, and nothing in it has a place to be marked.
export const rootedComponents = (work: Work): ComponentWork[] => liveComponents(work).filter(({ syntax }) => syntax.rootElement !== undefined);

export function refuse(work: Work, node: Node, what: string, why: string, fix: string, file?: string): never {
  reportForm(work, node, what, why, fix, file);
  return leave();
}

export function leave(): never {
  throw new Refusal();
}

// The script of a row is one component's: the module's own analysis reports the others, and an error here would end this one.
function isInOtherComponent(work: Work, found: Diagnostic): boolean {
  const own = work.components.find(({ live }) => live);
  return own !== undefined && found.file === work.input.file && !isWithin(rangeOf(own.fn), found) && work.components.some(({ fn }) => fn !== own.fn && isWithin(rangeOf(fn), found));
}

// One place has one error: the first is the cause of the others.
function add(work: Work, found: Diagnostic): boolean {
  const { severity, file, start, end } = found;
  if (work.input.part !== undefined && isInOtherComponent(work, found)) return false;
  if (severity === "error" && work.diagnostics.some((d) => d.severity === "error" && d.file === file && d.start === start && d.end === end)) return false;
  work.diagnostics.push(found);
  return true;
}

export function reportAt<Args extends readonly unknown[]>(
  work: Work,
  definition: Required<DiagnosticDefinition<Args>>,
  at: Node | Range,
  ...args: Args
): boolean {
  const { start, end } = "kind" in at ? rangeOf(at) : at;
  const { code, severity } = definition;
  return add(work, { code, severity, file: work.input.file, start, end, message: definition.message(...args), fix: definition.fix(...args) });
}

export function hasErrors(work: Work): boolean {
  return work.diagnostics.some((d) => d.severity === "error");
}

export function liveComponents(work: Work): ComponentWork[] {
  return work.components.filter((component) => component.live);
}

function refuseOutsideHandlers(work: Work): void {
  walk(work.input.tree, (node) => {
    if (!isJsxAttribute(node) || !(isHostElement(work.tags, node.parent.parent as JsxTagged) || handlerIn(node, work.functions).written)) return undefined;
    const name = jsxAttributeName(node);
    if (!isHandlerName(name) || work.components.some((component) => contains(component.fn, node))) return undefined;
    reportForm(
      work,
      node,
      `An \`${name}\` handler outside a component function`,
      "A handler runs for one instance of a component, and this JSX belongs to none.",
      `Put the element in a component, a function at module scope whose name starts with a capital letter, and use it here: \`function Item() { return <${jsxTagName(node.parent.parent as JsxTagged)} ${name}={…} />; }\`.`,
    );
    return undefined;
  });
}

function isTopLevel(fn: ComponentFunction, tree: SourceFile): boolean {
  if (isPlacedFunction(fn)) return true;
  if (isFunctionDeclaration(fn)) return fn.parent === tree;
  let parent = fn.parent;
  while (isParenthesizedExpression(parent)) parent = parent.parent;
  if (isExportAssignment(parent)) return parent.parent === tree;
  return isVariableDeclaration(parent) && parent.parent.parent.parent === tree;
}

function refuseLiveShapes(work: Work): void {
  const live = liveComponents(work);
  if (live.length === 0) return;
  for (const component of live) {
    if (!isTopLevel(component.fn, work.input.tree)) {
      reportForm(
        work,
        component.fn,
        `A live component declared inside another function${passedTo(work, component.fn)}`,
        "Its script is a module of its own, which cannot see the variables of the function around it.",
        `Move \`${component.name}\` to the top level of the module, and pass it what it reads from the outer function as props.`,
      );
    }
    const second = component.syntax.returns[1];
    if (second !== undefined) {
      reportForm(
        work,
        second,
        `A live component with more than one \`return\`${passedTo(work, component.fn)}`,
        "The instance lives on the one root element, so every path has to give the same one.",
        "Keep one `return` with one root element, and choose inside it: `<div>{ready ? <p>…</p> : <p>…</p>}</div>`.",
      );
    }
  }
  for (const name of declaredNames(work.input.tree)) {
    if (name.text.startsWith("$")) {
      const plain = name.text.replace(/^\$+/, "") || "value";
      reportForm(
        work,
        name,
        `A declaration named \`${name.text}\``,
        "Names that start with `$` are reserved for the compiler in a module with a live component.",
        `Rename \`${name.text}\`, for example to \`${plain}\`.`,
      );
    }
  }
}

function strip(component: ComponentWork): ComponentModel {
  const { fn, syntax: _syntax, facts: _facts, forms: _forms, ...rest } = component;
  const refs = component.refs.map(({ name, all, elements, reads }) => ({ name, all, elements, reads }));
  const resources = component.resources.map(({ name, bit, site, fetcher, reads, calls }) => ({ name, bit, site, fetcher, reads, calls }));
  return { ...rest, name: formName(component.name, component.form), exportName: component.exportName && formName(component.exportName, component.form), live: component.live && !component.idle, refs, resources, fn: rangeOf(fn), open: component.live ? openStatements(fn).map(rangeOf) : [] };
}

// The type checker knows no node that a stage made, but it knows the call that an element was written as.
const isUnknown = (node: Node): boolean => madeNodes.has(node) && callOf(node) === node;

// What is asked for is kept, because the steps after it and the other forms of a component ask for the same nodes.
export function typesOf(work: Work, nodes: readonly Node[], more: () => readonly Node[] = () => []): ReadonlyMap<Node, Type> {
  const { fetched, input } = work;
  if (fetched?.generation === input.session.generation() && nodes.every((node) => fetched.types.has(node) || isUnknown(node))) return fetched.types;
  const asked = [...new Set([...nodes, ...more()])].filter((node) => !isUnknown(node));
  const answers = input.session.types(asked);
  const types = new Map(asked.map((node, index) => [node, answers[index] as Type]));
  work.fetched = { generation: input.session.generation(), types };
  return types;
}

// Types cannot move to a new compiler process, so a step that lost its process runs once more, without the diagnostics it had added.
export function retryOnce(work: Work, step: () => void): void {
  const { session } = work.input;
  const reported = work.diagnostics.length;
  const generation = session.generation();
  try {
    step();
  } catch (error) {
    if (session.generation() === generation) throw error;
    work.diagnostics.length = reported;
    step();
  }
}

function unfollowedStep(work: Work): void {
  const found = unfollowedIn(work);
  const told = toldBy(work);
  const nodes = [...found.map(({ node }) => node), ...told];
  if (nodes.length === 0) return;
  retryOnce(work, () => {
    const types = typesOf(work, nodes, () => []);
    work.input.queries.prime(nodes.map((node) => types.get(node) as Type));
    refuseUnfollowed(work, types, found);
    noteUntold(work, types, told);
  });
}

function typesStep(
  work: Work,
  captureNodes: readonly Node[],
  bindingNodes: readonly Node[],
  props: ReadonlyMap<ComponentWork, Node>,
  names: Names,
): void {
  const rendered = new Map(liveComponents(work).map((component) => [component, renderedNodes(work, component)]));
  const provided = mayBeFresh(work);
  const unfollowed = unfollowedIn(work);
  const told = toldBy(work);
  const nodes = [...captureNodes, ...bindingNodes, ...liveComponents(work).flatMap(({ syntax }) => [...syntax.passed.keys()]), ...props.values(), ...provided, ...unfollowed.map(({ node }) => node), ...told, ...[...rendered.values()].flat(), ...work.keyless.flatMap(({ item, fields }): readonly Node[] => (item === undefined ? fields : [item]))];
  retryOnce(work, () => {
    const types = typesOf(work, nodes, () => (work.components.some(({ forms }) => forms > 1) ? hiding(new Set(), () => nodesTypesStepMayAsk(work)) : []));
    work.input.queries.prime(nodes.map((node) => types.get(node) as Type));
    checkCaptureTypes(work, types, checkControls(work, types));
    checkPassed(work, types, names);
    refuseUnfollowed(work, types, unfollowed);
    noteUntold(work, types, told);
    setShapes(work, types, names);
    setKeyFixes(work, types);
    setFresh(work, provided, types);
    if (hasErrors(work)) return;
    const typeOf = (node: Node): Type => types.get(node) as Type;
    setNested(work, new Map([...props].map(([component, node]) => [component, typeOf(node)])), new Map([...rendered].map(([component, found]) => [component, found.map(typeOf)])));
  });
}

// The first pass compiles the first form of every component, and each further one the next form of those that have it.
export function analyse(input: AnalyseInput): Analysis {
  const derive = new Set<number>();
  const callable = new Set<number>();
  const crowded = new Set<number>();
  let fetched: Work["fetched"];
  for (;;) {
    const known = derive.size + callable.size + crowded.size;
    const { analysis, types } = analyseForms(input, derive, callable, crowded, fetched);
    if (derive.size + callable.size + crowded.size === known) return analysis;
    fetched = types;
  }
}

function analyseForms(input: AnalyseInput, derive: Set<number>, callable: Set<number>, crowded: Set<number>, fetched: Work["fetched"]): { analysis: Analysis; types: Work["fetched"] } {
  const first = analyseForm(input, 0, fetched, derive, callable, crowded);
  const passes = [first];
  for (let form = 1; form < first.forms; form += 1) passes.push(analyseForm(input, form, first.fetched, derive, callable, crowded));
  return { analysis: passes.length === 1 ? first.analysis : merge(passes.map(({ analysis }) => analysis)), types: first.fetched };
}

function unite(found: readonly (readonly Range[])[]): Range[] {
  return [...new Map(found.flat().map((range) => [range.start, range])).values()].sort((one, other) => one.start - other.start);
}

// The names of a tag, which only the form that returns it knows. Those that make a form are written for that form alone.
function uniteTags(models: readonly ModuleModel[]): TagUse[] {
  const found = new Map<number, TagUse>();
  for (const { tags, components } of models) {
    const isPicked = ({ opening, tag, inner }: TagUse): boolean => inner !== true && components.some(({ fn, picks }) => fn.start <= opening && opening < fn.end && picks.some((pick) => pick.tag === tag));
    for (const use of tags) if (found.get(use.opening)?.names === undefined) found.set(use.opening, isPicked(use) ? { ...use, names: undefined } : use);
  }
  return [...found.values()].sort((one, other) => one.opening - other.opening);
}

function merge(passes: readonly Analysis[]): Analysis {
  const [first] = passes as readonly [Analysis];
  const models = passes.map(({ model }) => model);
  const seen = new Set<string>();
  const diagnostics = passes.flatMap((pass) => pass.diagnostics).filter(({ code, file, start, end }) => {
    const key = `${code}\n${file}\n${start}\n${end}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return {
    ...first,
    diagnostics,
    model: {
      ...first.model,
      tags: uniteTags(models),
      components: models.flatMap(({ components }, form) => components.filter((component) => form === 0 || component.form === form)),
      clientImports: unite(models.map(({ clientImports }) => clientImports)),
      clientScope: unite(models.map(({ clientScope }) => clientScope)),
      clientExports: [...new Map(models.flatMap(({ clientExports }) => clientExports).map((specifiers) => [JSON.stringify(specifiers), specifiers])).values()],
      clientOnlyImports: first.model.clientOnlyImports.filter(({ start }) => models.every(({ clientOnlyImports }) => clientOnlyImports.some((range) => range.start === start))),
    },
  };
}

function analyseForm(input: AnalyseInput, form: number, fetched: Work["fetched"], derive: Set<number>, callable: Set<number>, crowded: Set<number>): { analysis: Analysis; forms: number; fetched: Work["fetched"] } {
  const hidden = new Set<Node>();
  return hiding(hidden, () => {
    const work = { ...startWork(input, form, hidden), fetched, derive, callable, crowded };
    return { analysis: analyseWork(work), fetched: work.fetched, forms: Math.max(1, ...work.components.map(({ forms }) => forms)) };
  });
}

function startWork(input: AnalyseInput, form: number, hidden: Set<Node>): Work {
  return {
    input,
    form,
    hidden,
    needs: new Map(),
    makers: new Map(),
    tags: [],
    fetched: undefined,
    always: undefined,
    derive: new Set(),
    callable: new Set(),
    crowded: new Set(),
    components: [],
    shared: new Map(),
    functions: new Set([...valueImports(input.tree).flatMap(({ local, specifier, name }) => functionPaths(input.facts?.get(specifier)?.get(name), local)), ...namespaceImports(input.tree).flatMap(({ local, specifier }) => [...(input.facts?.get(specifier) ?? [])].flatMap(([name, fact]) => functionPaths(fact, `${local}.${name}`)))]),
    untold: [],
    loose: [],
    refAttributes: [],
    diagnostics: [],
    failed: noFailures(),
    keyless: [],
    module: { clientImports: [], clientReads: [], clientScope: [], clientExports: [], leftOut: [], clientOnlyImports: [], stores: [], contexts: [], types: [...input.tree.statements].filter((statement) => isInterfaceDeclaration(statement) || isTypeAliasDeclaration(statement)).map(rangeOf) },
  };
}

function reportGiven(work: Work): void {
  for (const { node, what, why, fix } of problemsOf(work.input.tree)) reportForm(work, node, what, why, fix);
}

function analyseWork(work: Work): Analysis {
  const { input } = work;
  const finish = (): Analysis => ({
    source: input.tree.text,
    model: { file: input.file, tags: work.tags, components: work.components.map(strip), functions: [...work.functions], rowGives: givenInRows(work), kept: keptByBuild(work), members: membersGiven(work), handlerMembers: membersInHandlers(work), untold: [...work.untold, ...objectsGiven(work)], loose: work.loose, follows: [...work.shared].filter(([, fact]) => isFollowed(fact)).map(([name]) => name).sort(), ...work.module },
    diagnostics: explainFollowed(work),
    facts: input.facts,
  });
  const run = (...steps: readonly ((work: Work) => void)[]): void => {
    for (const step of steps) stage(work, () => step(work));
  };
  work.shared = sharedNames(work);
  run(reportGiven, findReact, findTags, refuseHeadSpreads, readStores, findComponents, findHeadless, checkReturned, failReact, readContexts, checkLiveTags, refuseOutsideHandlers, refuseLiveShapes, checkLoad, refuseLost);
  run(readLiveProps, readState, readConsumers, refuseLateFirsts, readLifecycle, readRefs, checkReserved, checkStyleNames);
  if (liveComponents(work).length === 0) {
    run(() => unfollowedStep(work));
    run(placeStaticRefs, () => {
      if (work.module.stores.length === 0) return;
      const nodes = candidates(work);
      reachStores(work, resolveNames(work, nodes, input.session.declarations(nodes, input.tree.fileName)));
    });
    return finish();
  }

  let names: Map<Node, NameInfo> = new Map();
  run(() => {
    const nodes = candidates(work);
    names = resolveMembers(work, resolveNames(work, nodes, input.session.declarations(nodes, input.tree.fileName)));
  });
  run(() => resolveProps(work, names), () => resolveShared(work, names), checkStateCount);
  // Two states of one component would share a bit, and every mask below would be wrong.
  if (liveComponents(work).some((component) => bitsOf(component) > 31)) return finish();
  run(() => checkPlaced(work, names));
  spreadFailure(work, names);
  run(() => checkLiveProps(work, names), () => findClientJsx(work), () => classify(work, names), () => checkCalledAround(work, names), () => checkSpreads(work, names), () => checkState(work, names));
  run(() => placeRefs(work, (id) => names.get(id)?.declaration));
  spreadFailure(work, names);
  let bindingNodes: readonly Node[] = [];
  let captureNodes: readonly Node[] = [];
  run(() => findRuns(work, names), () => findLifecycle(work, names));
  run(() => {
    bindingNodes = findBindings(work, names);
  });
  run(() => findHandlers(work, names), () => findGiven(work, names), () => keepLiveProps(work, names));
  run(() => {
    captureNodes = buildCaptures(work, names);
  });

  const props = new Map<ComponentWork, Node>();
  for (const component of liveComponents(work)) {
    const parameter = component.fn.parameters[0];
    if (parameter !== undefined) props.set(component, parameter);
  }
  run(() => typesStep(work, captureNodes, bindingNodes, props, names));
  run(numberMarkers, () => setConditionals(work, names), setProjections, () => refuseLostChildren(work), () => markOutdone(work), setPassive, setIslands);
  if (hasErrors(work)) return finish();
  findControls(work, names);
  setInlined(work, names);
  delegateLoops(work);
  planFlush(work);
  setIds(work);
  return finish();
}
