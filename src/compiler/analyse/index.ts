import { type Diagnostic, type DiagnosticDefinition, location } from "../diagnostics/index.ts";
import {
  isInterfaceDeclaration,
  isTypeAliasDeclaration,
  type CallExpression,
  type ComponentFunction,
  declaredNames,
  type Expression,
  handlerIn,
  isHandlerName,
  isExportAssignment,
  isFunctionDeclaration,
  isJsxAttribute,
  isParenthesizedExpression,
  isVariableDeclaration,
  type JsxAttribute,
  type JsxElement,
  type JsxExpression,
  type JsxSelfClosingElement,
  type JsxSpreadAttribute,
  type JsxTagged,
  jsxAttributeName,
  type Node,
  type ReturnStatement,
  type SourceFile,
  type Statement,
  type VariableDeclaration,
  walk,
} from "../ts/nodes.ts";
import type { Queries, Type } from "../ts/queries.ts";
import type { SourceRoot } from "../source-packages.ts";
import type { Session } from "../ts/session.ts";
import { type BranchForm, setConditionals } from "./branches.ts";
import { checkReserved, findBindings, setShapes } from "./bindings.ts";
import { buildCaptures, type CapturedFields, checkCaptureTypes, type Names, reachStores, resolveNames, setIslands } from "./captures.ts";
import { candidates, classify, setInlined } from "./classify.ts";
import { findComponents, renderedNodes, setNested } from "./components.ts";
import { readContexts } from "./context.ts";
import type { Facts, SharedFact } from "./facts.ts";
import { delegateLoops, findGiven, findHandlers } from "./events.ts";
import { checkControls, findControls } from "./controls.ts";
import { findLifecycle, type LifecycleSyntax, readLifecycle } from "./effects.ts";
import { planFlush } from "./flush.ts";
import { checkLiveProps, explainFollowed, type HeldProps, keepLiveProps, passedTo, type PassSyntax, readLiveProps, resolveProps, setPassive } from "./live-props.ts";
import { type ChannelWork, readConsumers, resolveShared, sharedNames } from "./shared.ts";
import { readStores } from "./stores.ts";
import { setIds } from "./ids.ts";
import { type ClientListForm, type ClientListWork, type ListForm, setProjections } from "./lists.ts";
import { checkLoad } from "./load.ts";
import { numberMarkers } from "./markers.ts";
import type {
  Assignment,
  Binding,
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
  TagUse,
  Taken,
} from "./model.ts";
import type { Followed } from "./passes.ts";
import type { Places } from "./places.ts";
import { placeRefs, placeStaticRefs, readRefs } from "./refs.ts";
import { resolveMembers, type ResourceWork } from "./resource.ts";
import { findRuns } from "./runs.ts";
import { checkSpreads, refuseHeadSpreads } from "./spreads.ts";
import { checkState, checkStateCount, readState } from "./state.ts";
import { checkLiveTags, findTags, isHostElement } from "./tags.ts";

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
  // What `places` says of a row variant, which is analysed on its own.
  hideable?: boolean;
}

export interface Analysis {
  source: string;
  model: ModuleModel;
  diagnostics: readonly Diagnostic[];
  facts?: AnalyseInput["facts"];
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
  | { kind: "resource" | "refresh"; resource: ResourceWork };

export type TakenWork = Taken & { reads: { range: Range; shorthand: boolean }[] };

export interface PassedSyntax {
  element: Node;
  reads: number;
  pass: PassSyntax;
  held: HeldProps;
}

export interface GivenSyntax {
  attribute: JsxAttribute;
  element: Node;
  value: Node;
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
  returns: ReturnStatement[];
  returned: Node | undefined;
  rootElement: HostElement | undefined;
  initials: Map<StateVariable, Node>;
  derivedCalls: Map<DerivedConstant, CallExpression>;
  own: Map<number, Own>;
  bodyFunctions: BodyFunction[];
  handlers: HandlerSyntax[];
  gives: GivenSyntax[];
  givenFor: Map<Given, Node>;
  lifecycle: LifecycleSyntax[];
  bindings: BindingSyntax[];
  passes: PassedSyntax[];
  handlerFor: Map<Handler, HandlerOrigin>;
  bindingFor: Map<Binding, BindingOrigin>;
  captureNodes: Map<Capture, Node>;
  captureElements: Map<Capture, Node>;
  captureFields: Map<Capture, CapturedFields>;
  unbounded: boolean;
  loopIndex: Map<Node, { name: string; reads: Range[] }>;
  marked: Map<Node, number>;
  direct: Set<Handler>;
  consumers: Map<number, string>;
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
  root: Range;
  rootHtml: boolean;
  states: StateVariable[];
  derived: DerivedConstant[];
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
  flush: FlushPlan;
  receives: Received[];
  takes: TakenWork[];
  gives: Given[];
  passive: boolean;
  core: Core | undefined;
  inner: boolean;
  late: boolean;
  deep: boolean;
  holds: boolean;
  hideable: boolean;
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
  types: Range[];
  clientScope: Range[];
  clientExports: Range[][];
  clientOnlyImports: Range[];
  stores: StoreModel[];
  contexts: ContextModel[];
}

export interface Work {
  input: AnalyseInput;
  tags: readonly TagUse[];
  fetched: { generation: number; types: ReadonlyMap<Node, Type> } | undefined;
  components: ComponentWork[];
  shared: ReadonlyMap<string, SharedFact>;
  refAttributes: { attribute: JsxAttribute; value: Node }[];
  diagnostics: Diagnostic[];
  module: ModuleWork;
}

export function rangeOf(node: Node): Range {
  return { start: node.getStart(), end: node.end };
}

export const isWithin = (outer: Range, inner: Range): boolean => outer.start <= inner.start && inner.end <= outer.end;

export function contains(outer: Node, inner: Node): boolean {
  return outer.getStart() <= inner.getStart() && inner.end <= outer.end;
}

export function refuse(work: Work, node: Node | number, what: string): never {
  return refuseAt(work.input.tree, work.input.file, node, what);
}

export function refuseAt(tree: SourceFile, file: string, node: Node | number, what: string): never {
  const at = typeof node === "number" ? node : node.getStart();
  throw new Error(`${location(tree.text, file, at)}: ${what} is not supported.`);
}

export function reportAt<Args extends readonly unknown[]>(
  work: Work,
  definition: Required<DiagnosticDefinition<Args>>,
  at: Node | Range,
  ...args: Args
): void {
  const { start, end } = "kind" in at ? rangeOf(at) : at;
  const { code, severity } = definition;
  work.diagnostics.push({ code, severity, file: work.input.file, start, end, message: definition.message(...args), fix: definition.fix(...args) });
}

export function hasErrors(work: Work): boolean {
  return work.diagnostics.some((d) => d.severity === "error");
}

export function liveComponents(work: Work): ComponentWork[] {
  return work.components.filter((component) => component.live);
}

function refuseOutsideHandlers(work: Work): void {
  walk(work.input.tree, (node) => {
    if (!isJsxAttribute(node) || !(isHostElement(work.tags, node.parent.parent as JsxTagged) || handlerIn(node).written)) return undefined;
    const name = jsxAttributeName(node);
    if (!isHandlerName(name) || work.components.some((component) => contains(component.fn, node))) return undefined;
    return refuse(work, node, `An \`${name}\` handler outside a component function`);
  });
}

function isTopLevel(fn: ComponentFunction, tree: SourceFile): boolean {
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
      refuse(work, component.fn, `A live component declared inside another function${passedTo(work, component.fn)}`);
    }
    const second = component.syntax.returns[1];
    if (second !== undefined) refuse(work, second, `A live component with more than one \`return\`${passedTo(work, component.fn)}`);
  }
  for (const name of declaredNames(work.input.tree)) {
    if (name.text.startsWith("$")) {
      throw new Error(
        `${location(work.input.tree.text, work.input.file, name.getStart())}: A declaration named \`${name.text}\` is not compiled: names that start with \`$\` are reserved for the compiler in a module with a live component.`,
      );
    }
  }
}

function strip(component: ComponentWork): ComponentModel {
  const { fn, syntax: _syntax, ...rest } = component;
  const refs = component.refs.map(({ name, all, elements, reads }) => ({ name, all, elements, reads }));
  const resources = component.resources.map(({ name, bit, site, fetcher, reads, calls }) => ({ name, bit, site, fetcher, reads, calls }));
  return { ...rest, refs, resources, fn: rangeOf(fn) };
}

function typesOf(work: Work, nodes: readonly Node[]): ReadonlyMap<Node, Type> {
  const { fetched, input } = work;
  if (fetched?.generation === input.session.generation() && nodes.every((node) => fetched.types.has(node))) return fetched.types;
  const answers = input.session.types(nodes);
  return new Map(nodes.map((node, index) => [node, answers[index] as Type]));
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

function typesStep(
  work: Work,
  captureNodes: readonly Node[],
  bindingNodes: readonly Node[],
  props: ReadonlyMap<ComponentWork, Node>,
): void {
  const rendered = new Map(liveComponents(work).map((component) => [component, renderedNodes(work, component)]));
  const nodes = [...captureNodes, ...bindingNodes, ...props.values(), ...[...rendered.values()].flat()];
  retryOnce(work, () => {
    const types = typesOf(work, nodes);
    work.input.queries.prime(nodes.map((node) => types.get(node) as Type));
    checkCaptureTypes(work, types);
    checkControls(work, types);
    if (hasErrors(work)) return;
    setShapes(work, types);
    const typeOf = (node: Node): Type => types.get(node) as Type;
    setNested(work, new Map([...props].map(([component, node]) => [component, typeOf(node)])), new Map([...rendered].map(([component, found]) => [component, found.map(typeOf)])));
  });
}

export function analyse(input: AnalyseInput): Analysis {
  const work: Work = {
    input,
    tags: [],
    fetched: undefined,
    components: [],
    shared: new Map(),
    refAttributes: [],
    diagnostics: [],
    module: { clientImports: [], clientScope: [], clientExports: [], clientOnlyImports: [], stores: [], contexts: [], types: [...input.tree.statements].filter((statement) => isInterfaceDeclaration(statement) || isTypeAliasDeclaration(statement)).map(rangeOf) },
  };
  const finish = (): Analysis => ({
    source: input.tree.text,
    model: { file: input.file, tags: work.tags, components: work.components.map(strip), ...work.module },
    diagnostics: explainFollowed(work),
    facts: input.facts,
  });
  work.shared = sharedNames(work);
  findTags(work);
  if (hasErrors(work)) return finish();
  refuseHeadSpreads(work);
  readStores(work);
  findComponents(work);
  readContexts(work);
  checkLiveTags(work);
  refuseOutsideHandlers(work);
  refuseLiveShapes(work);
  checkLoad(work);
  readLiveProps(work);
  readState(work);
  readConsumers(work);
  readLifecycle(work);
  readRefs(work);
  checkReserved(work);
  if (hasErrors(work)) return finish();
  if (liveComponents(work).length === 0) {
    placeStaticRefs(work);
    if (work.module.stores.length > 0) {
      const nodes = candidates(work);
      reachStores(work, resolveNames(work, nodes, input.session.declarations(nodes, input.tree.fileName)));
    }
    return finish();
  }

  const nodes = candidates(work);
  const resolved = new Map(resolveMembers(work, resolveNames(work, nodes, input.session.declarations(nodes, input.tree.fileName))));
  resolveProps(work, resolved);
  resolveShared(work, resolved);
  checkStateCount(work);
  const names: Names = resolved;
  if (hasErrors(work)) return finish();
  checkLiveProps(work, names);
  if (hasErrors(work)) return finish();
  classify(work, names);
  checkSpreads(work, names);
  if (hasErrors(work)) return finish();
  checkState(work, names);
  if (hasErrors(work)) return finish();
  placeRefs(work, (id) => names.get(id)?.declaration);
  if (hasErrors(work)) return finish();
  findRuns(work, names);
  findLifecycle(work, names);
  const bindingNodes = findBindings(work, names);
  findHandlers(work, names);
  findGiven(work, names);
  if (hasErrors(work)) return finish();
  keepLiveProps(work, names);
  const captureNodes = buildCaptures(work, names);
  if (hasErrors(work)) return finish();

  const props = new Map<ComponentWork, Node>();
  for (const component of liveComponents(work)) {
    const parameter = component.fn.parameters[0];
    if (parameter !== undefined) props.set(component, parameter);
  }
  typesStep(work, captureNodes, bindingNodes, props);
  if (hasErrors(work)) return finish();
  numberMarkers(work);
  setConditionals(work, names);
  setProjections(work);
  setIslands(work);
  findControls(work, names);
  setInlined(work, names);
  delegateLoops(work);
  setPassive(work);
  planFlush(work);
  setIds(work);
  return finish();
}

