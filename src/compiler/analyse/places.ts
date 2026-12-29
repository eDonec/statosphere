import { basename } from "node:path";
import { isFunctionFact } from "./facts.ts";
import { type Find, type Followed, isWhole, type ModulePasses, type Slot, type Target, type Traits, type Tuck, type Use } from "./passes.ts";
import type { StoreField } from "./starts.ts";

// How the site uses a component: as the root of a live component, or with live props where they may have no value at build.
export interface Place {
  inner: boolean;
  // It is static itself, and stands between a live component and the one it returns.
  linked: boolean;
  late: boolean;
  // Elements it marks may stand in a side of another component, which can be in a template.
  deep: boolean;
  // Its sides may hold such elements.
  holds: boolean;
  // It may stand in a side itself, at any depth, so its effects stop while that side is hidden.
  hideable: boolean;
  // It may stand whole in a row of a client list, at any depth, and leave the page for good with it.
  rowed: boolean;
  // Something in it has to end then, and something in it asks for an id.
  ends: boolean;
  ids: boolean;
  // Its props that end at a form control as they are given, each with the attribute they set there.
  controls: ReadonlyMap<string, string>;
  // It holds a control whose handler may be given to it, at any depth.
  early: boolean;
  // The build may render it other than in the rows of a list that starts empty.
  filled: boolean;
}

export type Places = ReadonlyMap<string, Place>;

const keyOf = (file: string, name: string): string => `${file}\n${name}`;

const covers = (prop: string, given: string): boolean => prop === "*" || given === "*" || prop === given;

function followSlots(
  modules: ReadonlyMap<string, ModulePasses>,
  targetOf: (file: string, target: Target) => string | undefined,
  isMoving: (file: string, name: string, tuck: Tuck) => boolean,
): { deep: Set<string>; holds: Set<string>; known: ReadonlySet<string>; isTucked(to: string | undefined, prop: string): boolean; tucksPages: boolean } {
  const tucks = new Map<string, readonly string[]>();
  const slots = new Map<string, { to: string | undefined; slot: Slot }[]>();
  for (const [file, module] of modules) {
    for (const [name, found] of module.tucks) {
      const props = found.filter((tuck) => isMoving(file, name, tuck)).map(({ prop }) => prop);
      if (props.length > 0) tucks.set(keyOf(file, name), props);
    }
    for (const [name, found] of module.slots) slots.set(keyOf(file, name), found.map((slot) => ({ to: slot.target && targetOf(file, slot.target), slot })));
  }
  const deep = new Set<string>();
  const holds = new Set<string>();
  const known = new Set([...modules].flatMap(([file, { takes }]) => [...takes.keys()].map((name) => keyOf(file, name))));
  if (tucks.size === 0) return { deep, holds, known, isTucked: () => false, tucksPages: false };
  const reach = (to: string | undefined, given: string, seen: Set<string>): boolean => {
    if (to === undefined || !known.has(to)) {
      for (const key of tucks.keys()) holds.add(key);
      return true;
    }
    if (seen.has(`${to}\n${given}`)) return false;
    seen.add(`${to}\n${given}`);
    let found = tucks.get(to)?.some((prop) => covers(prop, given)) === true;
    if (found) holds.add(to);
    for (const { to: next, slot } of slots.get(to) ?? []) {
      if (slot.from.some((prop) => covers(prop, given)) && reach(next, slot.prop === "*" ? given : slot.prop, seen)) found = true;
    }
    return found;
  };
  for (const [key, found] of slots) for (const { to, slot } of found) if (slot.jsx && reach(to, slot.prop, new Set())) deep.add(key);
  const tucksPages = [...known].some((key) => basename(key.split("\n")[0] ?? "").startsWith("_layout.") && reach(key, "children", new Set()));
  return { deep, holds, known, isTucked: (to, prop) => reach(to, prop, new Set()), tucksPages };
}

// Which props end at a form control, through every component that passes them on as they are.
function followControls(modules: ReadonlyMap<string, ModulePasses>, targetOf: (file: string, target: Target) => string | undefined): Map<string, Map<string, string>> {
  const found = new Map([...modules].flatMap(([file, { controls }]) => [...controls].map(([name, props]) => [keyOf(file, name), new Map(props)] as const)));
  if (found.size === 0) return found;
  const passes = [...modules].flatMap(([file, { components }]) =>
    [...components].flatMap(([name, passes]) =>
      passes.flatMap(({ target, prop, alone, except }) => {
        const to = alone === undefined && except === undefined ? undefined : targetOf(file, target);
        return to === undefined ? [] : [{ from: keyOf(file, name), to, prop, alone, except }];
      }),
    ),
  );
  for (let changed = true; changed; ) {
    changed = false;
    for (const { from, to, prop, alone, except } of passes) {
      for (const [taken, attribute] of [...(found.get(to) ?? [])]) {
        const own = except === undefined ? (taken === prop ? alone : undefined) : except.includes(taken) ? undefined : taken;
        const props = found.get(from) ?? new Map<string, string>();
        if (own === undefined || props.has(own)) continue;
        found.set(from, props.set(own, attribute));
        changed = true;
      }
    }
  }
  return found;
}

function followEarly(modules: ReadonlyMap<string, ModulePasses>, targetOf: (file: string, target: Target) => string | undefined): Set<string> {
  const found = new Set([...modules].flatMap(([file, { early }]) => [...early].map((name) => keyOf(file, name))));
  if (found.size === 0) return found;
  const passes = [...modules].flatMap(([file, { components }]) => [...components].flatMap(([name, given]) => given.map(({ target }) => ({ from: keyOf(file, name), to: targetOf(file, target) ?? "" }))));
  for (let size = -1; size !== found.size; ) {
    size = found.size;
    for (const { from, to } of passes) if (found.has(to)) found.add(from);
  }
  return found;
}

export function followPlaces(modules: ReadonlyMap<string, ModulePasses>, find: Find, followed: ReadonlyMap<string, Followed>): ReadonlyMap<string, Places> {
  const targetOf = (file: string, target: Target): string | undefined => {
    if ("local" in target) return keyOf(file, target.local);
    const fact = find(target.specifier, target.name, file);
    return fact?.kind === "component" ? keyOf(fact.file, fact.name) : undefined;
  };
  const controls = followControls(modules, targetOf);
  const early = followEarly(modules, targetOf);
  const isShared = (file: string, { specifier, name }: { specifier: string; name: string }): boolean => {
    const fact = find(specifier, name, file);
    return fact?.kind === "store" || (fact?.kind === "context" && fact.live);
  };
  const isMoving = (file: string, name: string, { when }: Pick<Tuck, "when">): boolean =>
    when.some((origin) => origin.kind === "state" || (origin.kind === "prop" ? followed.get(file)?.get(name)?.get(origin.name)?.handler === false : isShared(file, origin)));
  const inRow = (file: string, name: string, { row, ...use }: Pick<Use, "row" | "whole" | "inner">, to: string | undefined): boolean => isMoving(file, name, { when: row }) && (to === undefined || isWhole(modules, find, use, to));
  const inner = new Set<string>();
  const late = new Set<string>();
  const roots = new Map<string, string>();
  const passes = new Map<string, { to: string; hidden: boolean }[]>();
  for (const [file, module] of modules) {
    for (const [name, { target, live, uses, handlers }] of module.roots) {
      const to = targetOf(file, target);
      if (to === undefined) continue;
      const key = keyOf(file, name);
      roots.set(key, to);
      if (live || followed.get(file)?.has(name) === true || uses.some((use) => isShared(file, use)) || handlers.some(({ specifier, name }) => isFunctionFact(find(specifier, name, file)))) inner.add(to);
    }
    for (const [name, found] of module.components) {
      for (const { target, prop, except, hidden, row, whole, inner: nested } of found) {
        const to = targetOf(file, target);
        if (to === undefined) continue;
        const [toFile = "", toName = ""] = to.split("\n");
        const live = [...(followed.get(toFile)?.get(toName) ?? [])].filter(([given, { handler }]) => !handler && (except === undefined ? given === prop : !except.includes(given)));
        if (live.length === 0) continue;
        const key = keyOf(file, name);
        passes.set(key, [...(passes.get(key) ?? []), { to, hidden }]);
        if (hidden || inRow(file, name, { row, whole, inner: nested }, to)) late.add(to);
      }
    }
  }
  // A static component between two live ones is made live, so that the script of the outer one can reach the inner one.
  for (const key of inner) {
    const to = roots.get(key);
    if (to !== undefined) inner.add(to);
  }
  for (const key of late) for (const { to } of passes.get(key) ?? []) late.add(to);
  const { deep, holds, known, isTucked, tucksPages } = followSlots(modules, targetOf, isMoving);
  const hideable = new Set<string>(tucksPages ? known : []);
  const renders = new Map<string, (string | undefined)[]>();
  const named = [...modules].flatMap(([file, { values }]) => values.flatMap((value) => targetOf(file, value) ?? []));
  const mark = (into: Set<string>, to: string | undefined): void => {
    for (const key of to === undefined ? named : [to]) into.add(key);
  };
  const hide = (to: string | undefined): void => mark(hideable, to);
  const rowed = new Set<string>();
  const filled = new Set<string>();
  const isEmpty = (file: string, start: boolean | StoreField): boolean => {
    if (typeof start === "boolean") return start;
    const fact = find(start.specifier, start.name, file);
    return fact?.kind === "store" && fact.empty.includes(start.field);
  };
  for (const [file, module] of modules) {
    for (const target of module.loose) {
      const to = target && targetOf(file, target);
      hide(to);
      mark(filled, to);
    }
    for (const [name, found] of module.uses) {
      const resolved = found.map((use) => ({ ...use, to: use.target && targetOf(file, use.target) }));
      renders.set(keyOf(file, name), resolved.map(({ to }) => to));
      for (const { to, when, within } of resolved) if (isMoving(file, name, { when }) || within.some(({ target, prop }) => isTucked(target && targetOf(file, target), prop))) hide(to);
      for (const { to, ...use } of resolved) {
        if (inRow(file, name, use, to)) mark(rowed, to);
        if (!use.empty.some((start) => isEmpty(file, start))) mark(filled, to);
      }
    }
  }
  for (const key of hideable) for (const to of renders.get(key) ?? []) hide(to);
  for (const key of rowed) for (const to of renders.get(key) ?? []) mark(rowed, to);
  // What holds of a component holds of each one that renders it.
  const reach = (holds: (file: string, name: string) => boolean): Set<string> => {
    const found = new Set([...rowed].filter((key) => holds(...(key.split("\n") as [string, string]))));
    for (let size = -1; size !== found.size; ) {
      size = found.size;
      for (const key of rowed) if (renders.get(key)?.some((to) => to === undefined || found.has(to)) === true) found.add(key);
    }
    return found;
  };
  const traitsOf = (file: string, name: string): Traits | undefined => modules.get(file)?.traits.get(name);
  const ends = reach((file, name) => traitsOf(file, name)?.ends === true || traitsOf(file, name)?.uses.some((use) => isShared(file, use)) === true);
  const ids = reach((file, name) => traitsOf(file, name)?.ids === true);
  const byFile = new Map<string, Map<string, Place>>();
  for (const key of new Set([...inner, ...late, ...deep, ...holds, ...ends, ...ids, ...early, ...controls.keys(), ...[...hideable].filter((key) => modules.get(key.split("\n")[0] ?? "")?.effects === true)])) {
    const [file = "", name = ""] = key.split("\n");
    byFile.set(file, (byFile.get(file) ?? new Map<string, Place>()).set(name, { inner: inner.has(key), linked: inner.has(key) && roots.has(key), late: late.has(key), deep: deep.has(key), holds: holds.has(key), hideable: hideable.has(key), rowed: rowed.has(key), ends: ends.has(key), ids: ids.has(key), controls: controls.get(key) ?? new Map(), early: early.has(key), filled: filled.has(key) }));
  }
  return byFile;
}
