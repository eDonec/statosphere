export interface Range {
  start: number;
  end: number;
}

export interface ModuleModel {
  file: string;
  components: readonly ComponentModel[];
  clientImports: readonly Range[];
  clientScope: readonly Range[];
  clientOnlyImports: readonly Range[];
}

export interface ComponentModel {
  name: string;
  exportName: string | undefined;
  fn: Range;
  live: boolean;
  id: string;
  nested: boolean;
  root: Range;
  states: readonly StateVariable[];
  derived: readonly DerivedConstant[];
  clientFunctions: readonly ClientFunction[];
  elements: readonly MarkedElement[];
  bindings: readonly Binding[];
  handlers: readonly Handler[];
  captures: readonly Capture[];
  flush: FlushPlan;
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
  readCount: number;
  inlined: boolean;
}

export interface ClientFunction {
  name: string;
  declaration: Range;
  assignsMask: number;
  readsMask: number;
}

export interface MarkedElement {
  marker: number;
  opening: Range;
  count: "one" | "many";
  index: string | undefined;
  wrapper: boolean;
  html: boolean;
}

export type BindingTarget =
  | { kind: "property"; name: string }
  | { kind: "aria"; property: string }
  | { kind: "boolean"; name: string }
  | { kind: "attribute"; name: string }
  | { kind: "class"; form: "string" | "literal" }
  | { kind: "style"; form: "string" | "literal" }
  | { kind: "text" };

export interface Binding {
  element: number;
  target: BindingTarget;
  expression: Range;
  shape: "string" | "number" | "boolean" | "general";
  mask: number;
}

export interface Handler {
  element: number;
  event: string;
  capture: boolean;
  delegated: boolean;
  source:
    | { kind: "inline"; fn: Range; body: Range; parameter: string | undefined; spliced: boolean }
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
}

export interface FlushPlan {
  blocks: readonly { mask: number | undefined; bindings: readonly number[] }[];
}
