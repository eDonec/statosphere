export interface Range {
  start: number;
  end: number;
}

export interface TagUse {
  opening: number;
  names: readonly string[] | undefined;
}

export interface ModuleModel {
  file: string;
  tags: readonly TagUse[];
  components: readonly ComponentModel[];
  clientImports: readonly Range[];
  clientScope: readonly Range[];
  clientExports: readonly (readonly Range[])[];
  clientOnlyImports: readonly Range[];
}

export interface ComponentModel {
  name: string;
  exportName: string | undefined;
  fn: Range;
  live: boolean;
  id: string;
  dev: boolean;
  nested: boolean;
  root: Range;
  rootHtml: boolean;
  states: readonly StateVariable[];
  derived: readonly DerivedConstant[];
  clientFunctions: readonly ClientFunction[];
  elements: readonly MarkedElement[];
  bindings: readonly Binding[];
  handlers: readonly Handler[];
  captures: readonly Capture[];
  assignments: readonly Assignment[];
  runs: readonly Run[];
  refs: readonly Ref[];
  effects: readonly Effect[];
  clients: readonly ClientBody[];
  flush: FlushPlan;
}

// A body that runs once at attach, or an effect's: how it is written in place, or that it must be called.
export interface Lifecycle {
  statement: Range;
  fn: Range;
  body: Range;
  form: "expression" | "block" | "function";
  async: boolean;
  trailing: { statement: Range; value: Range } | undefined;
  cleanup: "none" | "function" | "maybe";
  calls: boolean;
  assigns: number;
  flushes: boolean;
  guarded: boolean;
}

export interface Effect extends Lifecycle {
  mask: number;
}

export type ClientBody = Lifecycle;

export interface Ref {
  name: string;
  all: boolean;
  elements: readonly number[];
  reads: readonly { range: Range; shorthand: boolean }[];
}

export interface Run {
  body: Range;
  last: number | undefined;
  guarded: boolean;
  value: boolean;
  awaits: readonly Range[];
}

export interface Assignment {
  range: Range;
  mask: number;
  form: "set" | "prefix" | "postfix" | "pattern" | "loop";
  name: string;
  target: Range;
  operator: string;
  value: Range | undefined;
  used: boolean;
  late: boolean;
  interrupted: boolean;
}

export interface StateVariable {
  name: string;
  bit: number;
  declaration: Range;
  initialiser: Range;
  capture: number | undefined;
}

export interface DerivedConstant {
  names: readonly string[];
  accessors: readonly string[];
  declaration: Range;
  expression: Range;
  mask: number;
  inlined: boolean;
  reads: readonly DerivedRead[];
}

export interface DerivedRead {
  range: Range;
  name: number;
  shorthand: boolean;
}

export interface ClientFunction {
  name: string;
  declaration: Range;
  keyword: string | undefined;
  values: readonly { range: Range; shorthand: boolean }[];
  wrapper: Wrapper | undefined;
}

export interface Wrapper {
  parameters: boolean;
  callsThis: boolean;
  value: boolean;
  guarded: boolean;
}

export interface MarkedElement {
  marker: number;
  opening: Range;
  count: "one" | "many";
  index: string | undefined;
  indexReads: readonly Range[];
  wrapper: boolean;
  html: boolean;
}

export type BindingTarget =
  | { kind: "property"; name: string }
  | { kind: "aria"; property: string }
  | { kind: "boolean"; name: string }
  | { kind: "attribute"; name: string }
  | { kind: "class"; form: "string" }
  | { kind: "class"; form: "literal"; entries: readonly ClassEntry[] }
  | { kind: "style"; form: "string" }
  | { kind: "style"; form: "literal"; property: string }
  | { kind: "text" };

export type Shape = "string" | "number" | "boolean" | "general";

export interface ClassEntry {
  name: string | undefined;
  value: Range;
}

export interface Binding {
  element: number;
  target: BindingTarget;
  expression: Range;
  shape: Shape;
  mask: number;
}

export interface Handler {
  element: number;
  event: string;
  capture: boolean;
  delegated: boolean;
  source:
    | { kind: "inline"; fn: Range; body: Range; parameter: string | undefined; spliced: boolean; functionExpression: boolean }
    | { kind: "named"; name: string };
  currentTargets: readonly Range[];
  assignsMask: number;
  guarded: boolean;
  passive: boolean;
  fired: readonly string[] | undefined;
}

export interface Capture {
  slot: number;
  scope: "instance" | "iteration";
  element: number | undefined;
  expression: Range;
  reads: readonly Range[];
  offset: number;
  shape: Shape;
}

export interface FlushPlan {
  blocks: readonly { mask: number | undefined; bindings: readonly number[] }[];
}
