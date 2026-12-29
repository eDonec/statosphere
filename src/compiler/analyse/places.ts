import { basename } from "node:path";
import { fieldPlace, isFunctionAt, makesLive, withMoves } from "./facts.ts";
import type { PropTest } from "./forms.ts";
import type { Given, Shape } from "./shapes.ts";
import { type Find, followsState, isFixedTest, isWhole, type LiveUse, type ModulePasses, type Origin, type SitePasses, type Slot, type Target, type Traits, type Tuck, type Use } from "./passes.ts";

// How the site uses a component: as the root of a live component, or with live props where they may have no value at build.
export interface Place {
  // It gives another component a function that the browser calls, and so has a script.
  gives: boolean;
  // Where its tags stand that a row writes in place and gives a function.
  written: ReadonlySet<number>;
  // No tag of the site names it, so what it calls is not looked for.
  unused: boolean;
  // The props that its client code reads, or may.
  asked: readonly string[];
  // Those of them that every use has to give.
  always: readonly string[];
  // Props that a script may read before anything is passed, with the component whose script it is.
  runs: readonly (readonly [prop: string, by: string])[];
  // What its tags give that the browser calls in that use, as `start name`.
  gets: ReadonlySet<string>;
  inner: boolean;
  // It is static itself, and stands between a live component and the one it returns.
  linked: boolean;
  late: boolean;
  // The use that makes it late, and where that stands.
  lateBy: string | undefined;
  // It reads a context whose provider may be such a one, so the build may render it before the fields have a value.
  unfed: boolean;
  // Elements it marks may stand in a side of another component, which can be in a template.
  deep: boolean;
  // Its sides may hold such elements.
  holds: boolean;
  // It may stand in a side itself, at any depth, so its effects stop while that side is hidden.
  hideable: boolean;
  // It writes no element that could be its root.
  rootless: boolean;
  // Where the tags stand that it returns and that may write something other than one element of their own.
  apart: readonly number[];
  // It may stand whole in a row of a client list, at any depth, and leave the page for good with it.
  rowed: boolean;
  // Something in it has to end then, and something in it asks for an id.
  ends: boolean;
  ids: boolean;
  // It may stand more than once on one element, each time with another component on it.
  again: boolean;
  // Its props that end at a form control as they are given, each with the attribute they set there.
  controls: ReadonlyMap<string, string>;
  // It may be shown later and gives fields that follow state to components, whose first values it brings by then.
  away: boolean;
  // Its props that hold a function which it, or a component it hands them to, calls in the build.
  calls: ReadonlySet<string>;
}

export type Places = ReadonlyMap<string, Place>;

const keyOf = (file: string, name: string): string => `${file}\n${name}`;

// What a use says of a prop, or undefined where its text does not.
type Known = (prop: string) => "yes" | "no" | "absent" | undefined;

const knownIn = ({ props, open }: Given, outer: Known): Known => (prop) => {
  const given = props.get(prop);
  if (typeof given === "object") return outer(given.prop);
  return given ?? (open ? undefined : "absent");
};

function meets({ prop, is, spare }: PropTest, known: Known): boolean | undefined {
  const value = known(prop);
  if (value === undefined || (value === "absent" && spare)) return undefined;
  if (is === "yes") return value === "yes";
  if (is === "no") return value !== "yes";
  return (value === "absent") === (is === "absent");
}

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

// Puts the components that a tag may hold in the place of the tag.
function withTags(given: ReadonlyMap<string, ModulePasses>, tags: SitePasses["tags"]): ReadonlyMap<string, ModulePasses> {
  return new Map(
    [...given].map(([file, module]) => {
      if (module.held.size === 0) return [file, module];
      const each = <T extends { target: Target | undefined }>(name: string, found: readonly T[]): T[] =>
        found.flatMap((entry) => {
          const { target } = entry;
          if (target === undefined || !("held" in target)) return [entry];
          return (tags.get(file)?.get(name)?.get(target.held) ?? []).flatMap((value) => ("file" in value ? [{ ...entry, target: value }] : []));
        });
      const all = <T extends { target: Target | undefined }>(found: ReadonlyMap<string, readonly T[]>): Map<string, T[]> => new Map([...found].map(([name, entries]) => [name, each(name, entries)]));
      const uses = new Map([...all(module.uses)].map(([name, found]) => [name, found.map((use) => ({ ...use, within: each(name, use.within) }))]));
      const targets = (name: string, found: readonly Target[]): Target[] => each(name, found.map((target) => ({ target }))).map(({ target }) => target);
      const roots = new Map([...module.roots].map(([name, use]) => [name, { ...use, targets: targets(name, use.targets) }]));
      const components = new Map([...module.components].map(([name, found]) => [name, each(name, found.map((pass) => ("local" in pass.target && tags.get(file)?.get(name)?.has(pass.target.local) === true ? { ...pass, target: { held: pass.target.local } } : pass)))]));
      return [file, { ...module, uses, slots: all(module.slots), roots, components }];
    }),
  );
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

export function followPlaces(given: ReadonlyMap<string, ModulePasses>, find: Find, { live: followed, contexts, tags, givers, written, unused, asked, always, runs, gets }: SitePasses): ReadonlyMap<string, Places> {
  const modules = withTags(given, tags);
  const targetOf = (file: string, target: Target): string | undefined => {
    if ("local" in target) return keyOf(file, target.local);
    if ("file" in target) return keyOf(target.file, target.name);
    if ("held" in target) return undefined;
    const fact = find(target.specifier, target.name, file);
    return fact?.kind === "component" ? keyOf(fact.file, fact.name) : undefined;
  };
  const controls = followControls(modules, targetOf);
  const isShared = (file: string, component: string, { specifier, name, fields }: { specifier: string; name: string; fields?: readonly string[] | undefined }): boolean => {
    const fact = find(specifier, name, file);
    return makesLive(fact?.kind === "context" ? withMoves(fact, contexts.get(fact.file)?.get(fact.name)) : fact, fields, keyOf(file, component));
  };
  const isFollowed = (file: string, component: string, { name, fields = [] }: { name: string; fields?: readonly string[] }): boolean => fields.some((field) => fieldPlace(contexts.get(file)?.get(name), field, keyOf(file, component)) !== undefined);
  const isMoving = (file: string, name: string, { when }: Pick<Tuck, "when">): boolean =>
    when.some((origin) => origin.kind === "state" || (origin.kind === "context" ? isFollowed(file, name, origin) : (origin.kind === "prop" ? followsState(followed.get(file)?.get(name)?.get(origin.name)) && !isFixedTest(origin, followed.get(file)?.get(name)?.get(origin.name)) : isShared(file, name, origin))));
  const inRow = (file: string, name: string, { row, ...use }: Pick<Use, "row" | "whole" | "inner">, to: string | undefined): boolean => isMoving(file, name, { when: row }) && (to === undefined || isWhole(modules, find, use, to));
  const inner = new Set<string>();
  const isLive = (file: string, name: string, { live, uses, handlers, contexts: read }: LiveUse): boolean =>
    live || givers.has(keyOf(file, name)) || read.some((context) => isFollowed(file, name, context)) || followed.get(file)?.has(name) === true || uses.some((use) => isShared(file, name, use)) || handlers.some(({ specifier, name }) => isFunctionAt((head) => find(specifier, head, file), name));
  // A static one passes its children on, and may well give the one element that its parent shares.
  const rootless = new Set([...modules].flatMap(([file, module]) => [...module.rootless].flatMap(([name, use]) => (isLive(file, name, use) ? [keyOf(file, name)] : []))));
  const returned = [...modules].flatMap(([file, module]) => [...module.roots].flatMap(([name, { targets }]) => targets.map((target) => ({ key: keyOf(file, name), to: targetOf(file, target) }))));
  const late = new Map<string, string>();
  const roots = new Map<string, readonly string[]>();
  const isLiveKey = (key: string): boolean => {
    const [file = "", name = ""] = key.split("\n");
    const use = modules.get(file)?.lives.get(name);
    return use !== undefined && isLive(file, name, use);
  };
  const heldBy = (file: string, name: string, target: Target): Target[] => {
    const tag = "held" in target ? target.held : "local" in target ? target.local : undefined;
    const values = tag === undefined ? undefined : tags.get(file)?.get(name)?.get(tag);
    return values === undefined ? [target] : values.flatMap((value) => ("file" in value ? [value] : []));
  };
  // Whether a result is one element that no component has marked. `held` tells it of what a use puts between the tags.
  const isOne = (key: string, shape: Shape, nested: boolean, held: () => boolean, seen: readonly string[], known: Known): boolean => {
    const [file = "", name = ""] = key.split("\n");
    if (shape.kind === "none") return false;
    if (shape.kind === "either") return shape.of.every((side) => isOne(key, side, nested, held, seen, known));
    if (shape.kind === "when") {
      const found = shape.tests.map((test) => meets(test, known));
      if (found.includes(false)) return !shape.guard;
      return (!shape.guard || (found.length > 0 && found.every((one) => one === true))) && isOne(key, shape.shape, nested, held, seen, known);
    }
    if (shape.kind === "children") return held();
    if (shape.kind === "one") return !isLiveKey(key) || (!shape.marked && !isMoving(file, name, { when: shape.reads }));
    return heldBy(file, name, shape.target).every((target) => {
      const to = targetOf(file, target);
      if (to === undefined) return true;
      if (isLiveKey(to)) return !nested && !shape.nested;
      const [other = "", component = ""] = to.split("\n");
      // One that returns itself ends at another of its results, which is looked at beside it.
      return seen.includes(to) || (modules.get(other)?.shapes.get(component) ?? []).every((inner) => isOne(to, inner, nested || shape.nested, () => isOne(key, shape.holds, true, held, seen, known), [...seen, to], knownIn(shape.given, known)));
    });
  };
  const apart = new Map<string, readonly number[]>();
  const shared = new Map<string, ReadonlySet<string | undefined>>();
  for (const [file, { shapes }] of modules) {
    for (const [name, found] of shapes) {
      const key = keyOf(file, name);
      if (!isLiveKey(key)) continue;
      const components = found.map((shape) => (shape.kind === "when" ? shape.shape : shape)).filter((shape) => shape.kind === "component");
      const unsure = components.filter((shape) => !isOne(key, shape, false, () => false, [key], () => undefined));
      if (unsure.length === 0) continue;
      apart.set(key, unsure.map(({ at }) => at));
      shared.set(key, new Set(components.filter((shape) => !unsure.includes(shape)).flatMap(({ target }) => heldBy(file, name, target)).map((target) => targetOf(file, target))));
      rootless.add(key);
    }
  }
  for (let size = -1; size !== rootless.size; ) {
    size = rootless.size;
    for (const { key, to } of returned) if (to !== undefined && rootless.has(to)) rootless.add(key);
  }
  const passes = new Map<string, { to: string; hidden: boolean }[]>();
  for (const [file, module] of modules) {
    for (const [name, use] of module.roots) {
      const found = use.targets.flatMap((target) => targetOf(file, target) ?? []).filter((to) => !rootless.has(to) && shared.get(keyOf(file, name))?.has(to) !== false);
      if (found.length === 0) continue;
      if (!use.chosen || found.some(isLiveKey)) roots.set(keyOf(file, name), found);
      if (isLive(file, name, use)) for (const to of found) inner.add(to);
    }
    for (const [name, found] of module.components) {
      for (const { target, prop, except, place, hidden, row, whole, inner: nested } of found) {
        const to = targetOf(file, target);
        if (to === undefined) continue;
        const [toFile = "", toName = ""] = to.split("\n");
        const live = [...(followed.get(toFile)?.get(toName) ?? [])].filter(([given, { handler }]) => !handler && (except === undefined ? given === prop : !except.includes(given)));
        if (live.length === 0) continue;
        const key = keyOf(file, name);
        passes.set(key, [...(passes.get(key) ?? []), { to, hidden }]);
        if (late.has(to)) continue;
        if (hidden) late.set(to, `${place}, which stands in a branch that may be hidden`);
        else if (inRow(file, name, { row, whole, inner: nested }, to)) late.set(to, `${place}, which stands in a row that the browser makes`);
      }
    }
  }
  // A static component between two live ones is made live, so that the script of the outer one can reach the inner one.
  for (const key of inner) {
    for (const to of roots.get(key) ?? []) inner.add(to);
  }
  const comesBack = (key: string): boolean => {
    const reached = new Set(roots.get(key) ?? []);
    for (const to of reached) for (const next of roots.get(to) ?? []) reached.add(next);
    return reached.has(key);
  };
  const again = new Set([...inner].filter(comesBack));
  const contextOf = (file: string, target: Target): string | undefined => {
    if ("local" in target) return keyOf(file, target.local);
    const fact = "specifier" in target ? find(target.specifier, target.name, file) : undefined;
    return fact?.kind === "context" ? keyOf(fact.file, fact.name) : undefined;
  };
  const readers = new Map<string, string[]>();
  const fills = new Map<string, string[]>();
  for (const [file, module] of modules) {
    for (const [name, { contexts: read, uses }] of module.lives) {
      const found = [...read.map((context) => keyOf(file, context.name)), ...uses.flatMap((use) => contextOf(file, use) ?? [])];
      for (const context of found) readers.set(context, [...(readers.get(context) ?? []), keyOf(file, name)]);
    }
    for (const [name, found] of module.provides) {
      const takes = (origin: Origin): boolean => origin.kind === "context" || (origin.kind !== "state" && isMoving(file, name, { when: [origin] }));
      fills.set(keyOf(file, name), found.filter(({ fields }) => fields.some(({ from }) => from.some(takes))).flatMap(({ context }) => contextOf(file, context) ?? []));
    }
  }
  const unfed = new Map<string, string>();
  for (const [file, module] of modules) {
    for (const { context, place } of [...module.provides.values()].flat().filter(({ waits }) => waits)) {
      for (const to of readers.get(contextOf(file, context) ?? "") ?? []) unfed.set(to, `${place}, which stands in a branch that may be hidden`);
    }
  }
  const { deep, holds, known, isTucked, tucksPages } = followSlots(modules, targetOf, isMoving);
  const hideable = new Set<string>(tucksPages ? known : []);
  const renders = new Map<string, (string | undefined)[]>();
  const named = [...modules].flatMap(([file, { values }]) => values.flatMap((value) => targetOf(file, value) ?? []));
  const mark = (into: Set<string>, to: string | undefined): void => {
    for (const key of to === undefined ? named : [to]) into.add(key);
  };
  const hide = (to: string | undefined): void => mark(hideable, to);
  const rowed = new Set<string>();
  for (const [file, module] of modules) {
    for (const target of module.loose) hide(target && targetOf(file, target));
    for (const [name, found] of module.uses) {
      const resolved = found.map((use) => ({ ...use, to: use.target && targetOf(file, use.target) }));
      renders.set(keyOf(file, name), resolved.map(({ to }) => to));
      for (const { to, when, within } of resolved) if (isMoving(file, name, { when }) || within.some(({ target, prop }) => isTucked(target && targetOf(file, target), prop))) hide(to);
      for (const { to, ...use } of resolved) if (inRow(file, name, use, to)) mark(rowed, to);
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
  const follows = (file: string, name: string): boolean => modules.get(file)?.lives.get(name)?.contexts.some((context) => isFollowed(file, name, context)) === true;
  const ends = reach((file, name) => traitsOf(file, name)?.ends === true || traitsOf(file, name)?.uses.some((use) => isShared(file, name, use)) === true || follows(file, name));
  const isTold = (key: string): boolean => {
    const [file = "", name = ""] = key.split("\n");
    const module = modules.get(file);
    return module?.effects === true || follows(file, name) || module?.lives.get(name)?.uses.some((use) => isShared(file, name, use)) === true;
  };
  const ids = reach((file, name) => traitsOf(file, name)?.ids === true);
  const behind = new Map<string, Map<string, string>>();
  const away = new Set<string>();
  const passed = [...modules].flatMap(([file, { components }]) => [...components].flatMap(([name, found]) => found.map((pass) => ({ file, name, key: keyOf(file, name), pass, to: targetOf(file, pass.target) }))));
  for (let changed = true; changed; ) {
    changed = false;
    for (const { file, name, key, pass, to } of passed) {
      if (to === undefined || !(hideable.has(key) || rowed.has(key))) continue;
      const own = behind.get(key) ?? new Map<string, string>();
      const fields = pass.value.some((origin) => (origin.kind === "context" ? isFollowed(file, name, origin) : origin.kind === "import" ? isShared(file, name, { ...origin, fields: origin.fields ?? [] }) : false));
      if (fields && pass.except === undefined) away.add(key);
      const reads = fields || pass.value.some((origin) => origin.kind === "prop" && own.has(origin.name));
      for (const prop of pass.except === undefined ? (reads ? [pass.prop] : []) : [...own.keys()].filter((prop) => pass.except?.includes(prop) !== true)) {
        const known = behind.get(to) ?? new Map<string, string>();
        if (known.has(prop)) continue;
        behind.set(to, known.set(prop, pass.place));
        changed = true;
      }
    }
  }
  for (const [key, props] of behind) for (const place of [...props.values()].slice(0, 1)) if (!late.has(key)) late.set(key, `${place}, which may stand in a branch or a row that is shown later`);
  for (let size = -1; size !== late.size + unfed.size; ) {
    size = late.size + unfed.size;
    for (const [key, by] of [...late, ...unfed]) {
      for (const { to } of passes.get(key) ?? []) if (!late.has(to)) late.set(to, by);
      for (const context of fills.get(key) ?? []) for (const to of readers.get(context) ?? []) if (!unfed.has(to)) unfed.set(to, by);
    }
  }
  const calls = new Map([...modules].flatMap(([file, module]) => [...module.calls].map(([name, props]) => [keyOf(file, name), new Set(props)] as const)));
  for (let changed = true; changed; ) {
    changed = false;
    for (const { key, pass, to } of passed) {
      const called = to === undefined ? undefined : calls.get(to);
      if (called === undefined) continue;
      const own = calls.get(key) ?? new Set<string>();
      const before = own.size;
      for (const { name, from } of pass.handed) if (called.has(name)) own.add(from);
      if (pass.except !== undefined) for (const name of called) if (!pass.except.includes(name)) own.add(name);
      if (own.size > before) changed = true;
      calls.set(key, own);
    }
  }
  const byFile = new Map<string, Map<string, Place>>();
  for (const key of new Set([...givers, ...written.keys(), ...unused, ...asked.keys(), ...gets.keys(), ...away, ...[...calls].filter(([key, props]) => props.size > 0 && late.has(key)).map(([key]) => key), ...inner, ...late.keys(), ...unfed.keys(), ...deep, ...holds, ...rootless, ...ends, ...ids, ...controls.keys(), ...[...hideable].filter(isTold)])) {
    const [file = "", name = ""] = key.split("\n");
    byFile.set(file, (byFile.get(file) ?? new Map<string, Place>()).set(name, { gives: givers.has(key), written: written.get(key) ?? new Set<number>(), unused: unused.has(key), asked: [...(asked.get(key) ?? [])].sort(), always: [...(always.get(key) ?? [])].sort(), runs: [...(runs.get(key) ?? [])].sort(([one], [other]) => (one < other ? -1 : 1)), gets: gets.get(key) ?? new Set<string>(), inner: inner.has(key), linked: inner.has(key) && roots.has(key), late: late.has(key), lateBy: late.get(key), unfed: unfed.has(key), deep: deep.has(key), holds: holds.has(key), hideable: hideable.has(key), rootless: rootless.has(key), apart: apart.get(key) ?? [], rowed: rowed.has(key), ends: ends.has(key), ids: ids.has(key), again: again.has(key), controls: controls.get(key) ?? new Map(), away: away.has(key), calls: calls.get(key) ?? new Set() }));
  }
  return byFile;
}
