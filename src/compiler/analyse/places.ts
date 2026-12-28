import { basename } from "node:path";
import { type Fact, isFunctionFact, makesLive, withMoves } from "./facts.ts";
import type { LiveUse, ModulePasses, SitePasses, Slot, Target, Tuck } from "./passes.ts";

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
  // It writes no element that could be its root.
  rootless: boolean;
}

export type Places = ReadonlyMap<string, Place>;

type Find = (specifier: string, name: string, importer: string) => Fact | undefined;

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

export function followPlaces(modules: ReadonlyMap<string, ModulePasses>, find: Find, { live: followed, contexts }: SitePasses): ReadonlyMap<string, Places> {
  const targetOf = (file: string, target: Target): string | undefined => {
    if ("local" in target) return keyOf(file, target.local);
    const fact = find(target.specifier, target.name, file);
    return fact?.kind === "component" ? keyOf(fact.file, fact.name) : undefined;
  };
  const isShared = (file: string, { specifier, name, consumed = true }: { specifier: string; name: string; consumed?: boolean }): boolean => {
    const fact = find(specifier, name, file);
    return makesLive(fact?.kind === "context" ? withMoves(fact, contexts.get(fact.file)?.get(fact.name)) : fact, consumed);
  };
  const isFollowed = (file: string, name: string): boolean => contexts.get(file)?.get(name)?.followed === true;
  const inner = new Set<string>();
  const isLive = (file: string, name: string, { live, uses, handlers, contexts: read }: LiveUse): boolean =>
    live || read.some((context) => isFollowed(file, context)) || followed.get(file)?.has(name) === true || uses.some((use) => isShared(file, use)) || handlers.some(({ specifier, name }) => isFunctionFact(find(specifier, name, file)));
  // A static one passes its children on, and may well give the one element that its parent shares.
  const rootless = new Set([...modules].flatMap(([file, module]) => [...module.rootless].flatMap(([name, use]) => (isLive(file, name, use) ? [keyOf(file, name)] : []))));
  const returned = [...modules].flatMap(([file, module]) => [...module.roots].map(([name, { target }]) => ({ key: keyOf(file, name), to: targetOf(file, target) })));
  for (let size = -1; size !== rootless.size; ) {
    size = rootless.size;
    for (const { key, to } of returned) if (to !== undefined && rootless.has(to)) rootless.add(key);
  }
  const late = new Set<string>();
  const roots = new Map<string, string>();
  const passes = new Map<string, { to: string; hidden: boolean }[]>();
  for (const [file, module] of modules) {
    for (const [name, use] of module.roots) {
      const to = targetOf(file, use.target);
      if (to === undefined || rootless.has(to)) continue;
      const key = keyOf(file, name);
      roots.set(key, to);
      if (isLive(file, name, use)) inner.add(to);
    }
    for (const [name, found] of module.components) {
      for (const { target, prop, except, hidden } of found) {
        const to = targetOf(file, target);
        if (to === undefined) continue;
        const [toFile = "", toName = ""] = to.split("\n");
        const live = [...(followed.get(toFile)?.get(toName) ?? [])].filter(([given, { handler }]) => !handler && (except === undefined ? given === prop : !except.includes(given)));
        if (live.length === 0) continue;
        const key = keyOf(file, name);
        passes.set(key, [...(passes.get(key) ?? []), { to, hidden }]);
        if (hidden) late.add(to);
      }
    }
  }
  // A static component between two live ones is made live, so that the script of the outer one can reach the inner one.
  for (const key of inner) {
    const to = roots.get(key);
    if (to !== undefined) inner.add(to);
  }
  for (const key of late) for (const { to } of passes.get(key) ?? []) late.add(to);
  const isMoving = (file: string, name: string, { when }: Pick<Tuck, "when">): boolean =>
    when.some((origin) => origin.kind === "state" || (origin.kind === "context" ? isFollowed(file, origin.name) : (origin.kind === "prop" ? followed.get(file)?.get(name)?.get(origin.name)?.handler === false : isShared(file, origin))));
  const { deep, holds, known, isTucked, tucksPages } = followSlots(modules, targetOf, isMoving);
  const hideable = new Set<string>(tucksPages ? known : []);
  const renders = new Map<string, (string | undefined)[]>();
  const named = [...modules].flatMap(([file, { values }]) => values.flatMap((value) => targetOf(file, value) ?? []));
  const hide = (to: string | undefined): void => {
    for (const key of to === undefined ? named : [to]) hideable.add(key);
  };
  for (const [file, module] of modules) {
    for (const target of module.loose) hide(target && targetOf(file, target));
    for (const [name, found] of module.uses) {
      const resolved = found.map((use) => ({ ...use, to: use.target && targetOf(file, use.target) }));
      renders.set(keyOf(file, name), resolved.map(({ to }) => to));
      for (const { to, when, within } of resolved) if (isMoving(file, name, { when }) || within.some(({ target, prop }) => isTucked(target && targetOf(file, target), prop))) hide(to);
    }
  }
  for (const key of hideable) for (const to of renders.get(key) ?? []) hide(to);
  const byFile = new Map<string, Map<string, Place>>();
  for (const key of new Set([...inner, ...late, ...deep, ...holds, ...rootless, ...[...hideable].filter((key) => modules.get(key.split("\n")[0] ?? "")?.effects === true)])) {
    const [file = "", name = ""] = key.split("\n");
    byFile.set(file, (byFile.get(file) ?? new Map<string, Place>()).set(name, { inner: inner.has(key), linked: inner.has(key) && roots.has(key), late: late.has(key), deep: deep.has(key), holds: holds.has(key), hideable: hideable.has(key), rootless: rootless.has(key) }));
  }
  return byFile;
}
