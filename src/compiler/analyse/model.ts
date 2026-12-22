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
  flush: FlushPlan;
}

export interface Assignment {
  range: Range;
  mask: number;
  statement: boolean;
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
