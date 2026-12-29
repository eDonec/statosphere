import type { ModulePasses, Target } from "./passes.ts";

// What an attribute, or a spread as `*`, gives: the props of its own component it reads, and "" for anything else.
export interface Gift {
  name: string;
  from: readonly string[];
  // The names a spread leaves out, or undefined where the compiler cannot tell what it holds.
  except?: readonly string[];
}

// A tag that may get a value and a handler for its change: a form control, or the components it may stand for.
export interface Feed {
  control: boolean;
  targets: readonly (Target | undefined)[];
  gifts: readonly Gift[];
}

// How a component hears what a visitor did to a control in it, at any depth.
export interface Heard {
  // Some use gives the control both a value and a handler.
  met: boolean;
  // The props that hold the value of any control in it, and "" for one the component gives itself. A use that gives one tells it when to write.
  values: readonly string[];
}

interface Needs {
  values: Set<string>;
  handlers: Set<string>;
}

export const controlValues: readonly string[] = ["value", "checked"];
export const controlHandlers: readonly string[] = ["onInput", "onChange", "onInputCapture", "onChangeCapture"];

const flowOf = (gifts: readonly Gift[], names: Iterable<string>): string[] =>
  [...names].flatMap((name) => {
    if (name === "") return [""];
    const written = gifts.filter((gift) => gift.name === name);
    if (written.length > 0) return written.flatMap(({ from }) => from);
    return gifts.filter((gift) => gift.name === "*" && gift.except?.includes(name) !== true).map(({ except }) => (except === undefined ? "" : name));
  });

export function followHeard(modules: ReadonlyMap<string, ModulePasses>, keyOf: (file: string, name: string) => string, targetOf: (file: string, target: Target) => string | undefined, named: readonly string[]): ReadonlyMap<string, Heard> {
  const feeds = [...modules].flatMap(([file, module]) =>
    [...module.feeds].flatMap(([name, found]) => found.map(({ targets, ...feed }) => ({ ...feed, from: keyOf(file, name), to: targets.flatMap((target) => (target === undefined ? named : (targetOf(file, target) ?? []))) }))),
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
  const loose = [...modules].flatMap(([file, module]) => module.loose.flatMap((target) => (target === undefined ? named : (targetOf(file, target) ?? []))));
  for (const key of loose) if (needs.has(key)) add(key, 3);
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
  return new Map([...written].map(([key, values]) => [key, { met: shapes.get(key)?.has(3) === true, values: [...values].sort() }]));
}
