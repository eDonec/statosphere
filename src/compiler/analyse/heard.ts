import { type Renaming, sourceName } from "../ts/nodes.ts";
import type { ModulePasses, Target } from "./passes.ts";

// What an attribute, or a spread as `*`, gives: the props of its own component it reads, and "" for anything else.
export interface Gift {
  name: string;
  from: readonly string[];
  // The names a spread leaves out, or undefined where the compiler cannot tell what it holds.
  except?: readonly string[];
  rename?: Renaming;
  // It comes with the element that `<Slot>` is given, beside what `<Slot>` has.
  beside?: true;
}

// A tag that may get a value and a handler for its change: a form control, or the components it may stand for.
export interface Feed {
  control: boolean;
  // The control may be a radio button, or a field that a visitor types in.
  radio: boolean;
  typed: boolean;
  // It stands in a row of a list.
  row: boolean;
  targets: readonly (Target | undefined)[];
  gifts: readonly Gift[];
}

// A tag outside every component, whose value and handler are no props.
export type LooseFeed = Pick<Feed, "targets" | "gifts">;

// How a component hears what a visitor did to a control in it, at any depth.
export interface Heard {
  // Some use gives the control both a value and a handler.
  met: boolean;
  // The props that hold the value of any control in it that waits for its giver, and "" for one the component gives itself. A use that gives one tells it when to write.
  values: readonly string[];
  // It gives a handler of its own to a control beside a value, so it imports what runs one. Any other component gets that from its giver.
  brings: boolean;
  // Such a control may be a radio button, a field with only `change`, or stand in a row.
  hard: boolean;
}

interface Needs {
  values: Set<string>;
  handlers: Set<string>;
}

export const controlValues: readonly string[] = ["value", "checked"];
export const controlHandlers: readonly string[] = ["onInput", "onChange", "onInputCapture", "onChangeCapture"];

export function followHeard(modules: ReadonlyMap<string, ModulePasses>, keyOf: (file: string, name: string) => string, targetOf: (file: string, target: Target) => string | undefined, named: readonly string[], rowed: ReadonlySet<string>, isTooLong: (name: string) => boolean, heldBy: (file: string, name: string, target: Target) => readonly Target[]): ReadonlyMap<string, Heard> {
  const flowOf = (gifts: readonly Gift[], names: Iterable<string>): string[] =>
    [...names].flatMap((name) => {
      if (name === "") return [""];
      const named = gifts.filter((gift) => gift.name === name);
      const written = named.filter(({ beside }) => beside !== true);
      const found = named.filter(({ beside }) => beside === true).flatMap(({ from }) => from);
      if (written.length > 0) return [...found, ...written.flatMap(({ from }) => from)];
      if (isTooLong(name)) return found;
      return [...found, ...gifts.filter((gift) => gift.name === "*" && gift.except?.includes(name) !== true).flatMap(({ except, rename }) => (except === undefined ? "" : (sourceName(name, rename) ?? [])))];
    });
  // What a tag that stands for a function or a component of a prop is given on the site, in the place of any that could be meant.
  const toOf = (file: string, name: string, targets: readonly (Target | undefined)[]): string[] => {
    const held = targets.flatMap((target) => (target !== undefined && "held" in target ? heldBy(file, name, target).flatMap((one) => targetOf(file, one) ?? []) : []));
    return [...held, ...targets.flatMap((target) => (target === undefined ? (held.length > 0 ? [] : named) : (targetOf(file, target) ?? [])))];
  };
  const feeds = [...modules].flatMap(([file, module]) =>
    [...module.feeds].flatMap(([name, found]) => found.map(({ targets, ...feed }) => ({ ...feed, from: keyOf(file, name), to: toOf(file, name, targets) }))),
  );
  const needs = new Map<string, Needs>();
  const need = (key: string, values: readonly string[], handlers: readonly string[]): boolean => {
    if (values.length === 0 || handlers.length === 0) return false;
    const own = needs.get(key) ?? { values: new Set(), handlers: new Set() };
    needs.set(key, own);
    const before = own.values.size + own.handlers.size;
    for (const value of values) own.values.add(value);
    for (const handler of handlers) own.handlers.add(handler);
    return own.values.size + own.handlers.size > before;
  };
  for (const { control, from, gifts } of feeds) if (control) need(from, flowOf(gifts, controlValues), flowOf(gifts, controlHandlers));
  if (needs.size === 0) return new Map();
  for (let changed = true; changed; ) {
    changed = false;
    for (const { from, to, gifts } of feeds) {
      for (const { values, handlers } of to.flatMap((key) => needs.get(key) ?? [])) changed = need(from, flowOf(gifts, values), flowOf(gifts, handlers)) || changed;
    }
  }
  const written = new Map([...needs].map(([key, { values }]) => [key, new Set(values)]));
  for (const { control, from, gifts } of feeds) if (control) for (const value of flowOf(gifts, controlValues)) written.get(from)?.add(value);
  for (let changed = true; changed; ) {
    changed = false;
    for (const { from, to, gifts } of feeds) {
      const own = written.get(from);
      if (own === undefined) continue;
      const { size } = own;
      for (const value of flowOf(gifts, to.flatMap((key) => [...(written.get(key) ?? [])]))) own.add(value);
      changed ||= own.size > size;
    }
  }
  // Which of the two a use gives: 1 for a value, 2 for a handler.
  const shapes = new Map<string, Set<number>>();
  const add = (key: string, shape: number): boolean => {
    const { values, handlers } = needs.get(key) as Needs;
    const found = shapes.get(key) ?? new Set<number>();
    shapes.set(key, found);
    const size = found.size;
    found.add(shape | (values.has("") ? 1 : 0) | (handlers.has("") ? 2 : 0));
    return found.size > size;
  };
  const used = new Set(feeds.flatMap(({ to }) => to));
  for (const key of needs.keys()) if (!used.has(key)) add(key, 0);
  // No component around it could run its handler.
  const own: string[] = [];
  for (const [file, { looseFeeds }] of modules) {
    for (const { targets, gifts } of looseFeeds) {
      for (const key of targets.flatMap((target) => (target === undefined ? named : (targetOf(file, target) ?? [])))) {
        const { values, handlers } = needs.get(key) ?? {};
        if (values === undefined || handlers === undefined) continue;
        const shape = (flowOf(gifts, values).length > 0 ? 1 : 0) | (flowOf(gifts, handlers).length > 0 ? 2 : 0);
        add(key, shape);
        if (shape === 3 && flowOf(gifts, [...handlers].filter((name) => name !== "")).length > 0) own.push(key);
      }
    }
  }
  for (let changed = true; changed; ) {
    changed = false;
    for (const { from, to, gifts } of feeds) {
      for (const key of to) {
        const { values, handlers } = needs.get(key) ?? {};
        if (values === undefined || handlers === undefined) continue;
        for (const shape of needs.has(from) ? (shapes.get(from) ?? []) : [0]) {
          const given = (names: Iterable<string>, bit: number): number => (flowOf(gifts, names).some((name) => name === "" || (shape & bit) !== 0) ? bit : 0);
          changed = add(key, given(values, 1) | given(handlers, 2)) || changed;
        }
      }
    }
  }
  type Found = (typeof feeds)[number];
  const spread = (start: (feed: Found) => readonly string[]): ((keys: readonly string[]) => string[]) => {
    const found = new Map<string, Set<string>>();
    const add = (key: string, names: readonly string[]): boolean => {
      const own = found.get(key) ?? new Set<string>();
      const { size } = own;
      for (const name of names) own.add(name);
      if (own.size > 0) found.set(key, own);
      return own.size > size;
    };
    const at = (keys: readonly string[]): string[] => keys.flatMap((key) => [...(found.get(key) ?? [])]);
    for (const feed of feeds) if (feed.control) add(feed.from, start(feed));
    for (let changed = true; changed; ) {
      changed = false;
      for (const { from, to, gifts } of feeds) changed = add(from, flowOf(gifts, at(to))) || changed;
    }
    return at;
  };
  const radios = spread(({ radio, gifts }) => (radio ? flowOf(gifts, ["checked"]) : []));
  const inputs = spread(({ gifts }) => flowOf(gifts, controlHandlers.filter((name) => name.startsWith("onInput"))));
  const changes = spread(({ typed, gifts }) => (typed ? flowOf(gifts, controlHandlers.filter((name) => name.startsWith("onChange"))) : []));
  const brings = new Set(own);
  const hard = new Set(own);
  const inRows = new Set([...rowed, ...feeds.filter(({ row }) => row).map(({ from }) => from)]);
  for (let changed = true; changed; ) {
    changed = false;
    for (const { from, to } of feeds) {
      if (inRows.has(from) || !to.some((key) => needs.has(key) && inRows.has(key))) continue;
      inRows.add(from);
      changed = true;
    }
  }
  for (const feed of feeds) {
    const { control, from, to, gifts } = feed;
    const given = (names: readonly string[], own: (at: readonly string[]) => readonly string[]): string[] => flowOf(gifts, control ? names : own(to));
    const values = given(controlValues, (keys) => keys.flatMap((key) => [...(needs.get(key)?.values ?? [])]));
    const handlers = given(controlHandlers, (keys) => keys.flatMap((key) => [...(needs.get(key)?.handlers ?? [])].filter((name) => name !== "")));
    if (values.length === 0 || !handlers.includes("")) continue;
    brings.add(from);
    const ticks = given(feed.radio ? ["checked"] : [], radios);
    const typed = given(feed.typed ? ["onChange", "onChangeCapture"] : [], changes);
    const told = given(["onInput", "onInputCapture"], inputs);
    if (ticks.length > 0 || (typed.length > 0 && told.length === 0) || inRows.has(from)) hard.add(from);
  }
  // A row that is compiled into its list has no imports, so the component with the list has what the row would bring, and no one between them.
  const carries = new Set([...brings].filter((key) => rowed.has(key)));
  for (let changed = true; changed; ) {
    changed = false;
    for (const { from, to } of feeds) {
      if (!rowed.has(from) || carries.has(from) || !to.some((key) => carries.has(key))) continue;
      carries.add(from);
      changed = true;
    }
  }
  for (const { from, to, row } of feeds) {
    if (!row || !to.some((key) => carries.has(key))) continue;
    brings.add(from);
    hard.add(from);
  }
  // One that only hands a value on waits for its own giver, or the control behind it would wait for ever.
  const waiting = new Map([...written].filter(([key]) => shapes.get(key)?.has(3) === true));
  for (let changed = true; changed; ) {
    changed = false;
    for (const { from, to, gifts } of feeds) {
      const own = waiting.get(from) ?? new Set();
      const { size } = own;
      for (const value of flowOf(gifts, to.flatMap((key) => [...(waiting.get(key) ?? [])]))) own.add(value);
      if (own.size === size) continue;
      waiting.set(from, own);
      changed = true;
    }
  }
  return new Map([...new Set([...written.keys(), ...waiting.keys()])].map((key) => [key, { met: shapes.get(key)?.has(3) === true, values: [...(waiting.get(key) ?? [])].sort(), brings: brings.has(key), hard: hard.has(key) }]));
}
