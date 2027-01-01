import type { Heard } from "./heard.ts";
export interface Range {
  start: number;
  end: number;
}

export interface TagUse {
  opening: number;
  tag: string;
  names: readonly string[] | undefined;
  // It is a name of a function inside the component.
  inner?: true;
}

export interface GivenMember {
  range: Range;
  prop: string;
  tag: string;
  names: readonly { base: string; keys: readonly string[] }[];
}

// A member that only a handler takes. `text` is what the handler has for it, `isGiven` that it is the handler.
export interface HandlerMember extends GivenMember {
  text: string;
  isGiven: boolean;
}

// A value whose type may hold a function, which each use answers for in the render.
export interface LooseGiven {
  range: Range;
  props: readonly string[];
  tag: string;
  spread: boolean;
  // Where the object that holds it starts, and the prop that this object is, if it is one.
  base: string;
  own: boolean;
}

export interface ModuleModel {
  // The names of the contexts here that follow state, which the build tells apart from the ones it alone reads.
  follows: readonly string[];
  file: string;
  tags: readonly TagUse[];
  components: readonly ComponentModel[];
  clientImports: readonly Range[];
  // The names of those imports that client code reads. The statements hold others.
  clientReads: readonly string[];
  clientScope: readonly Range[];
  clientExports: readonly (readonly Range[])[];
  // The exports that the client variant does not have, or not with their value.
  leftOut: readonly LeftOut[];
  clientOnlyImports: readonly Range[];
  // The imports known to be functions, which a component may take as handlers.
  functions: readonly string[];
  // Where a row that writes a component in place gives it a function, which the build may call as well.
  rowGives: readonly number[];
  // Functions that the browser does not call in that use, which passes something else.
  kept: readonly number[];
  // The functions given by the name of a member, which code that no text shows may have set again.
  members: readonly GivenMember[];
  handlerMembers: readonly HandlerMember[];
  loose: readonly LooseGiven[];
  // Where the values start that a use gives a prop declared `unknown`, and that JSON may not hold.
  untold: readonly number[];
  stores: readonly StoreModel[];
  contexts: readonly ContextModel[];
  // The types this module declares, which tell the dev client whether a value from before an edit still fits.
  types: readonly Range[];
}

export interface LeftOut {
  name: string;
  line: number;
  // What it is or does, after its name: "is computed with `await`".
  reason: string;
  // Whether the browser can have it from a module without a component.
  movable: boolean;
  // Set where a bare statement changes it, so that the module it is imported from has another value.
  changed?: true;
}

export interface StoreModel {
  name: string;
  call: Range;
  initial: Range;
  persist: "local" | "session" | undefined;
  key: string | undefined;
  version: string;
  migrate: Range | undefined;
  reflect: readonly { field: string; attribute: string }[];
}

export interface ContextModel {
  name: string;
  id: string;
  call: Range;
}

export interface ComponentModel {
  name: string;
  exportName: string | undefined;
  fn: Range;
  live: boolean;
  id: string;
  island: Island;
  dev: boolean;
  removable: boolean;
  // It hands its start to a page entry that asks for it.
  held?: true;
  nested: boolean;
  hosts: boolean;
  // Whether something inside may have a script of its own.
  mayHold: boolean;
  root: Range;
  rootHtml: boolean;
  states: readonly StateVariable[];
  derived: readonly DerivedConstant[];
  // The constants of `.map()` callbacks that read state, which each element of the loop computes where it reads them.
  loopConstants: readonly DerivedConstant[];
  clientFunctions: readonly ClientFunction[];
  elements: readonly MarkedElement[];
  conditionals: readonly Conditional[];
  projections: readonly Projection[];
  lists: readonly ClientList[];
  bindings: readonly Binding[];
  handlers: readonly Handler[];
  captures: readonly Capture[];
  assignments: readonly Assignment[];
  runs: readonly Run[];
  waits: readonly Wait[];
  refs: readonly Ref[];
  resources: readonly Resource[];
  effects: readonly Effect[];
  clients: readonly ClientBody[];
  controls: Controls;
  flush: FlushPlan;
  // The bit that has only the rows filled that need a pass at the start, where the bits of their list would write a prop that has not arrived.
  first: number;
  receives: readonly Received[];
  // What a `<Slot>` changes in the browser with no value of the given element beside it, by where its opening starts.
  unmixed: readonly { at: number; name: string }[];
  // Names that a spread of the props, by its start, must not hold in the build, because the browser takes them from what stands before it.
  withheld: readonly { at: number; name: string }[];
  takes: readonly Taken[];
  // Props that the browser calls only in a use that passes something.
  unforced: readonly string[];
  built: readonly BuiltCall[];
  gives: readonly Given[];
  passive: boolean;
  // It would be `passive`, but for a function that it gives to a provider.
  holding: boolean;
  // The component this one returns in place of an element of its own.
  core: Core | undefined;
  // Which of the things it may return this is compiled for. The first one has the plain name.
  form: number;
  // What that is, in words that no other use of the component changes. It is empty for the component as it would be alone.
  variant: string;
  picks: readonly TagPick[];
  // No use gives it state together with these picks, so no list gets a new row of this form. How it reads the props that follow state in other uses.
  rowless?: readonly string[];
  split: SplitRoot | undefined;
  // The build chooses between more than one, or the value of a tag.
  chosen: boolean;
  // Nothing in this form is live, so it is written as in a static component.
  idle: boolean;
  // What the component returns that is no element, component or provider.
  bare: readonly { range: Range; guard: boolean; empty: boolean }[];
  // What it returns only where a tag holds something that no use was seen to give.
  unseen: readonly { range: Range; tags: readonly string[] }[];
  // It returns a provider, so an empty template before its children is its root.
  rootless: boolean;
  again: boolean;
  // It is static, and live only where it stands between a live component and the one that it returns.
  link: boolean;
  // A live component returns this one, so its attach function also takes the object that links it to that one.
  inner: boolean;
  // The build may render it before its live props have a value.
  late: boolean;
  // The build may render it before the fields it reads of a context have one.
  unfed: boolean;
  // As in `Place`.
  away: boolean;
  // Its elements may stand in a side of another component, in a template, so its lookups go into those.
  deep: boolean;
  // Its sides may hold elements of another component, so one that is not shown is kept in its template.
  holds: boolean;
  // It may stand in a side at any depth, or in a component that does, so its effects stop while it is out of the page.
  hideable: boolean;
  // Its rows may be in the page when its script runs.
  filled: boolean;
  heard: Heard;
  // It may stand in a row of a client list and holds work that ends with the row.
  ends: boolean;
  // The state whose first value is read from a live prop, so the browser computes it where the build had none.
  starts: readonly StateVariable[];
  // The tags of components of that kind.
  fed: readonly number[];
  // A side holds a component or children, in which an element can have a marker of this component and belong to another instance.
  mixed: boolean;
  inRows: boolean;
  row: boolean;
  reflects: readonly string[];
  channels: readonly Channel[];
  // The statements that only a line break separates from the next one.
  open: readonly Range[];
}

export interface Core {
  tag: string;
  file: string;
  name: string;
  live: boolean;
  forms: number;
  // It may stand on the element again, further in.
  again: boolean;
}

// A root that is the element of the component it returns, or in the uses where `when`, code of the build, is true, one of its own.
export interface SplitRoot {
  when: string;
  own: boolean;
}

// The value of a tag in the form that is compiled: the component `key` names, or an element.
export interface TagPick {
  tag: string;
  key: string;
  // It has no value, which the component tests like this before it comes to the tag.
  test?: "function" | "given";
}

export interface Received {
  state: StateVariable | undefined;
  prop?: string;
  // No use gives it state, so it keeps its first value.
  kept?: true;
  // As in `Follow`.
  text?: "class" | "style";
  // The element after `??` has it, so a use that gives none keeps the first value.
  spare?: true;
  fallback: Range | undefined;
  reads: Range[];
}

export interface Taken {
  prop: string;
  // Of a function under another name than `on*`, holds what a use gives in its place.
  capture?: number | undefined;
  reads: readonly { range: Range; shorthand: boolean }[];
}

export interface Given {
  element: number;
  // The marker of the list whose row holds the component.
  list: number | undefined;
  prop: string;
  value: Range;
  // The handler that a given element has of its own, which runs before. With `wins` it is another function, called in place of this one.
  before?: string;
  wins?: true;
  // Of an expression, `settled` says that the build knows whether it gives a handler, because no condition in it reads state.
  // A function has the states it reads.
  source: { kind: "function"; reads: number } | { kind: "refresh"; resource: string } | { kind: "expression"; settled: boolean } | { kind: "given"; prop: string };
}

// Consumers assign the state of a field, and only read one that is an expression of the provider.
export interface ChannelField {
  name: string;
  state: StateVariable | undefined;
  value: Range | undefined;
  mask: number;
  // Its expression makes a new object or function at each read, and a reader compares what it reads while it writes. `named` is a function of the component, `handed` one of a use that may answer otherwise.
  fresh?: "made" | "named" | "handed" | undefined;
  // Of a consumer: where it calls the field or gives it to an element as a handler, and the provider that makes it follow.
  called?: { start: number; place: string };
}

export interface Channel {
  kind: "store" | "context" | "provider";
  name: string;
  id: string | undefined;
  // It is a provider that stands around the root element.
  around: boolean;
  fields: readonly ChannelField[];
  // The name of a context in this module, which `name` is not where a component reads it.
  context: string;
  // The first provider that makes a context of the build follow state.
  followed: string | undefined;
  // Of such a provider: it gives first values only, so it follows nothing where the build has them.
  first?: boolean;
  // Of a consumer of such a context: where the build writes the fields it reads if the provider around it follows nothing.
  capture: number | undefined;
  // Of such a consumer: whether a field it reads may be a function, which only the provider has.
  takes?: boolean;
  // A read goes on behind `?.`, as in `box?.size.width`, so where no value is the script needs none either.
  absent: boolean;
  writes: readonly { range: Range; field: string }[];
  // The names that a pattern takes from the context, where they are read.
  picked: readonly Picked[] | undefined;
}

// State that starts from what its control holds at attach, and the mask of the other controls, which are written then.
export interface Controls {
  reads: readonly ControlRead[];
  written: number;
  meets: readonly Meeting[];
  // The components that have to know when this one has started, by their markers.
  wakes: readonly number[];
  // Those of them that the page may hold before the script runs.
  shown: readonly number[];
}

// A control that is written, and the handlers on it that take what a visitor did before the script.
export interface Meeting {
  binding: Binding;
  // It may be left alone at the start: a radio button for the one of its group that was chosen, a field with only `change` for the browser.
  waits: boolean;
  // It may be a radio button, whose group may hold another one that was chosen.
  radio: boolean;
  handlers: readonly Handler[];
}

export interface ControlRead {
  state: string;
  mask: number;
  element: number;
  property: string;
  number: boolean;
}

// Where the instance captures are: `data-p`, a data island, or the island in an instance with many bytes of them.
// `late` is `data-p` written after the children, whose projections it holds.
export type Island = "never" | "auto" | "always" | "late";

// A body that runs once at attach, or an effect's: how it is written in place, or that it must be called.
export interface Lifecycle {
  statement: Range;
  fn: Range;
  body: Range;
  form: "expression" | "block" | "function";
  calls: boolean;
  assigns: number;
  flushes: boolean;
  guarded: boolean;
}

export interface Effect extends Lifecycle {
  resource?: number;
  trailing: { statement: Range; value: Range } | undefined;
  cleanup: "none" | "function" | "maybe";
  mask: number;
}

export interface Resource {
  name: string;
  bit: number;
  site: Range;
  fetcher: Range;
  reads: readonly { range: Range; member: "value" | "loading" | "error" | "refresh" }[];
  calls: readonly Range[];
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
  assigns: number;
  value: boolean;
  awaits: readonly Range[];
}

// An `async` function that waits, and where its code resumes: after each `await`, and in a block a rejected one leads to.
export interface Wait {
  body: Range;
  block: boolean;
  awaits: readonly { range: Range; operand: Range }[];
  resumes: readonly Range[];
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
  // `x = !x`, which no value leaves unchanged.
  toggles: boolean;
  interrupted: boolean;
}

export interface StateVariable {
  name: string;
  local?: string;
  origin?: "live" | "context" | "store";
  bit: number;
  declaration: Range;
  initialiser: Range;
  capture: number | undefined;
  // A live prop that no use gives as `undefined`, so a test for that is fixed for each use.
  settled?: boolean;
  // Of a live prop that is a function: what is pushed says only that the function may answer otherwise.
  called?: boolean;
  absent?: true;
}

// A read of `local`, which a pattern takes from `field`, with the text of its default. With no `local` it is the call in `$use(Name).field`.
export interface Picked {
  range: Range;
  shorthand: boolean;
  field: string;
  local: string | undefined;
  fallback: string | undefined;
}

export interface DerivedConstant {
  names: readonly string[];
  accessors: readonly string[];
  declaration: Range;
  expression: Range;
  mask: number;
  inlined: boolean;
  // The reads of a projection that share the array the first of them computes in a pass.
  shared: readonly DerivedRead[];
  // Whether its value stays from one read of a flush to the next. Of its reads, `outside` are in code no flush runs and `mixed` in code that a flush and other code run.
  kept: boolean;
  // A constant of the author has a new value only where what it reads has, also between two flushes, so it compares that itself.
  keyed: boolean;
  outside: readonly DerivedRead[];
  mixed: readonly DerivedRead[];
  reads: readonly DerivedRead[];
}

export interface DerivedRead {
  range: Range;
  name: number;
  shorthand: boolean;
}

export interface ClientFunction {
  name: string;
  // The states it reads, also through what it calls.
  reads: number;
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
  assigns: number;
}

// What stands between the tags of a component is not in the page where an element given to it has children of its own: `outdone`.
export interface MarkedElement {
  marker: number;
  opening: Range;
  count: "one" | "many";
  index: string | undefined;
  indexReads: readonly Range[];
  wrapper: boolean;
  html: boolean;
  // The side of a branch this element is looked up from, and how many of it one such side holds.
  scope: number | undefined;
  each: "one" | "many";
  path?: string;
  outdone?: true;
}

export interface ConditionalTest {
  condition: Range;
  yes: number | ConditionalTest;
  no: number | ConditionalTest;
}

// An expression that shows one of its sides at most. A test names a side by its position in `sides`, -1 for none.
export interface Conditional {
  site: Range;
  test: ConditionalTest;
  sides: readonly { marker: number; component: string | undefined }[];
  mask: number;
  scope: number | undefined;
  each: "one" | "many";
  constant: number | undefined;
  outdone?: true;
}

export interface Projection {
  element: number;
  site: Range;
  list: Range;
  row: Range;
  source: Range;
  optional: boolean;
  mask: number;
  component: boolean;
  scope: number | undefined;
  // Whether the place around it is there once, or as often as a component writes its children.
  each: "one" | "many";
}

export interface ClientList {
  // Whether its parent must not be moved: a custom element, or one the compiler does not see.
  still: boolean;
  // Its rows read state that its source reads too, so a row with the same item may still change.
  again: boolean;
  // The state its source reads; `mask` adds what its rows read.
  given: number;
  marker: number;
  site: Range;
  source: Range;
  optional: boolean;
  key: Range;
  literalKey: string | undefined;
  row: Range;
  root: number | undefined;
  parameters: readonly RowParameter[];
  mask: number;
  scope: number | undefined;
  each: "one" | "many";
  outdone?: true;
  elements: readonly MarkedElement[];
  bindings: readonly Binding[];
  conditionals: readonly Conditional[];
  fill: readonly FlushBlock[];
  parts: readonly RowPart[];
  // The lists that stand in its rows.
  lists: readonly ClientList[];
  // The other elements a row can be, in the order of their keys, and the test that chooses among all of them.
  shapes: readonly ClientList[];
  choice: ConditionalTest | undefined;
  // Its fill holds functions that read the row, so it keeps the parameters of the callback and runs at attach.
  keeps: boolean;
  // It holds components whole: one that has to end with the row, one that asks for an id, and one that is given elements of the row.
  ends: boolean;
  ids: boolean;
  // The finished template of its rows holds no id after all.
  idless?: true;
  places: boolean;
}

export interface RowPart {
  marker: number;
  tag: string;
  file: string;
  name: string;
  literals: readonly { name: string; text: string }[];
  local: string;
  instance: boolean;
  started: boolean;
  consumes: boolean;
  // It writes what a visitor changes, so every pass that evaluates the list calls it.
  controls: boolean;
  hears: boolean;
  // It holds a control that a visitor may have changed before the script.
  met: boolean;
}

export interface RowParameter {
  pattern: Range;
  names: readonly string[];
  reads: readonly Range[];
}

export type BindingTarget =
  | { kind: "property"; name: string; optional?: true }
  | { kind: "aria"; property: string }
  | { kind: "boolean"; name: string }
  | { kind: "attribute"; name: string }
  | { kind: "url"; name: string; media: boolean }
  | { kind: "class"; form: "string" }
  | { kind: "class"; form: "literal"; entries: readonly ClassEntry[] }
  | { kind: "style"; form: "string" }
  | { kind: "style"; form: "literal"; property: string }
  // Entries of which a later one may decide over an earlier one, so they are written together, in the order of the object.
  | { kind: "style"; form: "ordered"; entries: readonly StyleEntry[] }
  | { kind: "text"; edited?: true }
  // What a behaviour is given, where a first value in it comes with the first pass. `given` is one on the element of a component.
  | { kind: "behaviour"; given: boolean }
  // `own` is what a given element has: `undefined` there is a value, and in a use that gives none it is not.
  // `hidden` is the slot that takes what the element has: a projection sets it on its row.
  // `again` is a function from the root of this component, the same one also where the state that it reads has changed.
  | { kind: "pass"; slot: number; text: string | undefined; hidden?: number; again?: true; own?: true }
  | { kind: "part"; prop: string | undefined; text?: string; again?: true };

export type Shape = "string" | "number" | "boolean" | "general";

export interface StyleEntry {
  property: string;
  value: Range;
  mask: number;
}

export interface ClassEntry {
  name: string | undefined;
  value: Range;
}

// A call of a function that a use gives, which the build alone makes. The rest is what may not follow state in that use.
export interface BuiltCall {
  call: Range;
  // Tells in the build whether this instance is given the function. Then nothing that `mask` names moves in it.
  test: string;
  mask: number;
  prop: string;
  given: readonly string[];
  owned: boolean;
  contexts: readonly string[];
}

export interface Binding {
  element: number;
  target: BindingTarget;
  expression: Range;
  shape: Shape;
  mask: number;
  held?: { prop: string; text: string; local: string };
  // Where the child is given a function that the build calls, it needs the value in a branch that is hidden too: always, or where this prop is one.
  called?: true | string;
  // The condition by which the build may have written this text itself.
  unless?: Range;
  mix?: Mix;
  // An object or an array of class names or style properties, of which the browser makes one text.
  words?: { style: boolean; entries: readonly ClassEntry[] };
}

// What a given element has of its own under the same name. It wins, or for a class or a style given as text stands beside the other.
export interface Mix {
  own: string;
  // As in `Binding.held`: what the build reads.
  text: string;
  join?: " " | ";";
  // The text that a `<Slot>` writes, where that follows nothing.
  value?: string;
}

export interface Handler {
  element: number;
  list: number | undefined;
  // As in `Given`.
  before?: string;
  event: string;
  capture: boolean;
  delegated: boolean;
  source:
    | { kind: "inline"; fn: Range; body: Range; parameter: string | undefined; spliced: boolean; functionExpression: boolean; takesEvent: boolean }
    | { kind: "named"; name: string; readsThis: boolean }
    | { kind: "refresh"; resource: string }
    | { kind: "given"; prop: string };
  currentTargets: readonly Range[];
  assignsMask: number;
  guarded: boolean;
  passive: boolean;
  // It does nothing where no parent gives the handler it calls.
  idle?: true;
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
  // The fields that are kept of the value, or of each of its items; undefined for all of it.
  pick: { each: boolean; fields: Fields } | undefined;
  // It may be `undefined`, so it is written in an array of its own.
  optional: boolean;
  // Of a prop declared `unknown`: its name, and the use that makes it follow state if there is one.
  open?: { prop: string; place: string | undefined };
  // An expression the build evaluates: client code reads it under a generated name.
  built: boolean;
  // The call of `$id()` in a constant that follows a prop, which the build makes once, before the constant.
  id?: true;
  // A condition that the build settles for each use: whether it wrote the text itself, on the side named here.
  written?: "yes" | "no";
  // What the build evaluates in the place of the expression.
  text?: string;
  // A use may give no value, which is written as `null`.
  absent?: true;
  // A use may give a function, which reaches the browser another way.
  called?: true;
}

export interface Fields {
  readonly [name: string]: true | Fields;
}

export interface BindingBlock {
  mask: number | undefined;
  bindings: readonly number[];
}

export interface ConditionalBlock {
  mask: number | undefined;
  conditional: number;
  sides: readonly (readonly FlushBlock[])[];
}

export interface ProjectionBlock {
  mask: number | undefined;
  projection: number;
}

export interface ListBlock {
  mask: number | undefined;
  list: number;
}

export type FlushBlock = BindingBlock | ConditionalBlock | ProjectionBlock | ListBlock;

export interface FlushPlan {
  blocks: readonly FlushBlock[];
  // Moving a branch can start a run of this component in the middle of its own flush.
  reentrant: boolean;
}
