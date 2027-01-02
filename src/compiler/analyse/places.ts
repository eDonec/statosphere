import { basename } from "node:path";
import { fieldPlace, isFunctionAt, makesLive, withMoves } from "./facts.ts";
import { followHeard, type Heard } from "./heard.ts";
import { contrary, type PropTest, type Tests } from "./forms.ts";
import { type Given, isPossible, type Known, knownIn, meets, type Results, type Shape, testIn, testText } from "./shapes.ts";
import { type Find, followPasses, followsState, isFixedTest, isWhole, lengthLimit, type LiveUse, type ModulePasses, type Origin, type Reached, type SitePasses, type Slot, type Target, type Traits, type Tuck, type Use } from "./passes.ts";
import type { StoreField } from "./starts.ts";
import { isHandlerProp } from "../ts/nodes.ts";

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
  // The contexts that its own script reads where it calls a prop, as `file` and `name`.
  calledWith: readonly (readonly [prop: string, contexts: readonly string[]])[];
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
  // Where it writes no element that could be its root.
  several: Results;
  // Where the tags stand that it returns and that may write something other than one element of their own.
  apart: readonly number[];
  // Those that it hands on to a live component which has no element of its own for what it is given there.
  through: readonly number[];
  // Those that write one element of their own in some uses of this component only, by where they stand.
  split: ReadonlyMap<number, Split>;
  // It may stand whole in a row of a client list, at any depth, and leave the page for good with it.
  rowed: boolean;
  // Something in it has to end then, and something in it asks for an id.
  ends: boolean;
  ids: boolean;
  // It may stand more than once on one element, each time with another component on it.
  again: boolean;
  // Its props that end at a form control as they are given, each with the attribute they set there.
  controls: ReadonlyMap<string, string>;
  heard: Heard | undefined;
  // The build may render it other than in the rows of a list that starts empty.
  filled: boolean;
  // It may be shown later and gives fields that follow state to components, whose first values it brings by then.
  away: boolean;
  // Its props that hold a function which it, or a component it hands them to, calls in the build.
  calls: ReadonlySet<string>;
}

// The result of a component that has a template of its own where `when`, code that reads its props, is true. `place` is its number among all results.
export interface Split {
  place: number;
  when: string;
  // The tag is one of `apart`, or else of `through`.
  apart: boolean;
}

export type Places = ReadonlyMap<string, Place>;

const keyOf = (file: string, name: string): string => `${file}\n${name}`;

const covers = (prop: string, given: string): boolean => prop === "*" || given === "*" || prop === given;

function followSlots(
  modules: ReadonlyMap<string, ModulePasses>,
  targetOf: (file: string, target: Target) => string | undefined,
  isMoving: (file: string, name: string, tuck: Pick<Tuck, "when">) => boolean,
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
  const isTextOf = (key: string, { texts }: Slot): boolean => {
    const [file = "", name = ""] = key.split("\n");
    return isMoving(file, name, { when: texts });
  };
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
  for (const [key, found] of slots) for (const { to, slot } of found) if ((slot.jsx || isTextOf(key, slot)) && reach(to, slot.prop, new Set())) deep.add(key);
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

export function followPlaces(given: ReadonlyMap<string, ModulePasses>, find: Find, { live: followed, contexts, tags, givers, written, unused, asked, always, runs, calledWith, gets, neverGiven }: SitePasses & Reached): ReadonlyMap<string, Places> {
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
  const hasOwn = (file: string, name: string, { live, uses, handlers, contexts: read }: LiveUse): boolean =>
    live || givers.has(keyOf(file, name)) || read.some((context) => isFollowed(file, name, context)) || uses.some((use) => isShared(file, name, use)) || handlers.some(({ specifier, name }) => isFunctionAt((head) => find(specifier, head, file), name));
  const isLive = (file: string, name: string, use: LiveUse): boolean => followed.get(file)?.has(name) === true || hasOwn(file, name, use);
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
  type Found = { tests: readonly (PropTest & { of?: string })[]; sure: boolean; open?: boolean };
  // Puts what the component around a use has to be given in the place of what the use gives. `open` is a result that the text of the use leaves open.
  // With `asks`, the component can ask for such a value itself, and what it cannot ask for is left to the finished page.
  const handedOn = (found: readonly Found[], to: string, key: string, given: Given, asks = false): Found[] =>
    found.flatMap((result): Found[] => {
      const tests: Found["tests"][number][] = [];
      let { sure, open = false } = result;
      for (const test of result.tests) {
        const made = test.of === to ? testIn(test, given) : test;
        const own = typeof made === "object" && made.local === true && !asks ? "use" : made;
        if (own === false) return [];
        if (typeof own === "object") tests.push(test.of === to ? { ...own, of: key } : own);
        else if (own !== true) sure = false;
        if (own === "use" && !asks) open = true;
      }
      return isPossible(tests) ? [{ tests, sure, open }] : [];
    });
  const beside = (tests: Tests, found: readonly Found[], key: string): Found[] => found.map((result) => ({ ...result, tests: [...tests.tests.map((test) => ({ ...test, of: key })), ...result.tests], sure: tests.sure && result.sure }));
  const unasked: Found = { tests: [], sure: true };
  // The results that are something other than one element which no component has marked. `held` tells those of what a use puts between the tags.
  const othersOf = (key: string, shape: Shape, nested: boolean, held: () => Found[], seen: readonly string[]): Found[] => {
    const [file = "", name = ""] = key.split("\n");
    if (shape.kind === "none") return [unasked];
    if (shape.kind === "either") return shape.of.flatMap((side) => othersOf(key, side, nested, held, seen));
    if (shape.kind === "when") {
      const missed = shape.tests.length === 0 ? [{ tests: [], sure: false }] : shape.tests.map((test) => ({ tests: [contrary(test)], sure: shape.sure }));
      return [...(shape.guard ? missed.flatMap((tests) => beside(tests, [unasked], key)) : []), ...beside(shape, othersOf(key, shape.shape, nested, held, seen), key)];
    }
    if (shape.kind === "children") return held();
    if (shape.kind === "one") return !isLiveKey(key) || (!shape.marked && !isMoving(file, name, { when: shape.reads })) ? [] : [unasked];
    const targets = heldBy(file, name, shape.target);
    return targets.flatMap((target) => {
      const to = targetOf(file, target);
      if (to === undefined) return [];
      if (isLiveKey(to)) return nested || shape.nested ? [unasked] : [];
      // One that returns itself ends at another of its results, which is looked at beside it.
      if (seen.includes(to)) return [];
      const inner = resultsOf(to).flatMap((result) => othersOf(to, result, nested || shape.nested, () => othersOf(key, shape.holds, true, held, seen), [...seen, to]));
      return handedOn(inner, to, key, shape.given).map((result) => (targets.length === 1 ? result : { ...result, sure: false }));
    });
  };
  const several = new Map<string, Map<string, Tests>>([...rootless].map((key) => [key, new Map([["", unasked]])]));
  // The components whose element another one never takes for its own, as pairs of the two.
  const parted = new Set<string>();
  const isNeverGiven = neverGiven((key) => {
    const [file = "", name = ""] = key.split("\n");
    const module = modules.get(file);
    const use = module?.lives.get(name);
    // In a row, one that keeps an instance has it in every use.
    const { instance = false, built = false } = module?.traits.get(name) ?? {};
    return (use !== undefined && hasOwn(file, name, use)) || (instance && !built);
  });
  const knownOf = (key: string): Known => (prop) => (isNeverGiven(key, prop) ? "undefined" : undefined);
  const canBe = (key: string, tests: readonly PropTest[], known: Known = () => undefined): boolean => tests.every((test) => meets(test, (prop) => known(prop) ?? knownOf(key)(prop)) !== false);
  const addSeveral = (key: string, { tests, sure }: Tests): void => {
    if (!canBe(key, tests) || !isPossible(tests)) return;
    const asked = tests.filter(({ local }) => local !== true);
    const isSure = sure && asked.length === tests.length;
    const named = new Map(asked.map(({ prop, is, value, spare, fallback }) => [[prop, is, value].join(), { prop, is, ...(value !== undefined && { value }), spare, ...(fallback !== undefined && { fallback }) }]));
    const found = several.get(key) ?? new Map<string, Tests>();
    several.set(key, found.set([isSure, ...[...named.keys()].sort()].join("\n"), { tests: [...named.values()], sure: isSure }));
  };
  const resultsOf = (key: string): readonly Shape[] => {
    const [file = "", name = ""] = key.split("\n");
    return modules.get(file)?.shapes.get(name) ?? [];
  };
  const componentsIn = (key: string) =>
    resultsOf(key).flatMap((shape, place) => {
      const inner = shape.kind === "when" ? shape.shape : shape;
      return inner.kind === "component" ? [{ shape: inner, place, chosen: shape.kind === "when" ? shape : unasked }] : [];
    });
  interface Leaf {
    key: string;
    at: number;
    place: number;
    apart: boolean;
    always: boolean;
    when: Set<string>;
  }
  const leaves = new Map<string, Leaf>();
  // A result with no element of its own there has a template, in each use or in those that pass the tests.
  const part = (key: string, { shape, place, chosen }: ReturnType<typeof componentsIn>[number], found: readonly Found[], apart: boolean): void => {
    for (const { tests, sure, open } of found) {
      if (!canBe(key, tests)) continue;
      const isParted = sure || open === true;
      addSeveral(key, { tests: [...chosen.tests, ...tests], sure: chosen.sure && isParted });
      if (!isParted) continue;
      const id = `${key}\n${shape.at}`;
      const leaf = leaves.get(id) ?? { key, at: shape.at, place, apart, always: false, when: new Set() };
      if (tests.length === 0) leaf.always = true;
      else leaf.when.add(tests.map(testText).join(" && "));
      leaves.set(id, leaf);
    }
  };
  const isAlways = (key: string, { at }: { at: number }): boolean => leaves.get(`${key}\n${at}`)?.always === true;
  const shared = new Map<string, ReadonlySet<string | undefined>>();
  for (const [file, { shapes }] of modules) {
    for (const name of shapes.keys()) {
      const key = keyOf(file, name);
      if (!isLiveKey(key)) continue;
      const components = componentsIn(key);
      for (const one of components) {
        const found = othersOf(key, one.shape, false, () => [unasked], [key]);
        part(key, one, found.map((result) => (result.sure ? result : { ...result, open: true })), true);
      }
      if (components.some(({ shape }) => isAlways(key, shape))) shared.set(key, new Set(components.filter(({ shape }) => !isAlways(key, shape)).flatMap(({ shape }) => heldBy(file, name, shape.target)).map((target) => targetOf(file, target))));
    }
  }
  // One that returns another has no element of its own where that one has none, for what it is given there.
  const size = (): number => [...several.values()].reduce((all, found) => all + found.size, leaves.size) + [...leaves.values()].reduce((all, leaf) => all + leaf.when.size + (leaf.always ? 1 : 0), 0);
  for (let before = -1; before !== size(); ) {
    before = size();
    for (const { key, to } of returned) {
      const inner = to === undefined ? undefined : several.get(to);
      if (to === undefined || inner === undefined) continue;
      const [file = "", name = ""] = key.split("\n");
      const uses = componentsIn(key).filter(({ shape }) => heldBy(file, name, shape.target).some((target) => targetOf(file, target) === to));
      if (uses.length === 0) addSeveral(key, unasked);
      for (const use of uses) {
        const { given } = use.shape;
        const reached = [...inner.values()].filter(({ tests }) => canBe(to, tests, knownIn(given, knownOf(key))));
        const found = handedOn(reached.map(({ tests, sure }) => ({ tests: tests.map((test) => ({ ...test, of: to })), sure })), to, key, given, true);
        part(key, use, found, false);
      }
      if (uses.every(({ shape }) => isAlways(key, shape))) parted.add(`${key}\n${to}`);
    }
  }
  const settled = new Map<string, { apart: number[]; through: number[]; split: Map<number, Split> }>();
  for (const { key, at, place, apart, always: isOwn, when } of [...leaves.values()].sort((one, other) => one.at - other.at)) {
    const found = settled.get(key) ?? { apart: [], through: [], split: new Map() };
    if (!isOwn) found.split.set(at, { place, when: [...when].sort().join(" || "), apart });
    else (apart ? found.apart : found.through).push(at);
    settled.set(key, found);
  }
  const passes = new Map<string, { to: string; hidden: boolean }[]>();
  for (const [file, module] of modules) {
    for (const [name, use] of module.roots) {
      const found = use.targets.flatMap((target) => targetOf(file, target) ?? []).filter((to) => !parted.has(`${keyOf(file, name)}\n${to}`) && shared.get(keyOf(file, name))?.has(to) !== false);
      if (found.length === 0) continue;
      if (!use.chosen || found.some(isLiveKey)) roots.set(keyOf(file, name), found);
      if (isLive(file, name, use)) for (const to of found) inner.add(to);
    }
    for (const [name, found] of module.components) {
      for (const { target, prop, except, place, hidden, row, whole, inner: nested } of found) {
        const to = targetOf(file, target);
        if (to === undefined) continue;
        const [toFile = "", toName = ""] = to.split("\n");
        const live = [...(followed.get(toFile)?.get(toName) ?? [])].filter(([given, follow]) => followsState(follow) && (except === undefined ? given === prop : !except.includes(given)));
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
      fills.set(keyOf(file, name), found.filter(({ fields }) => fields.some(({ from, first }) => [...from, ...first].some(takes))).flatMap(({ context }) => contextOf(file, context) ?? []));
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
  const heard = followHeard(modules, keyOf, targetOf, named, rowed, lengthLimit(modules), heldBy);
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
  // Any reader of a context may call what its provider was given.
  for (const [file, module] of modules) for (const [name, found] of module.provides) {
    const given = found.flatMap(({ fields }) => fields.flatMap(({ name: field, called }) => (isHandlerProp(field) ? [] : (called?.props ?? []).flatMap((origin) => (origin.kind === "prop" ? [origin.name] : [])))));
    if (given.length > 0) calls.set(keyOf(file, name), new Set([...(calls.get(keyOf(file, name)) ?? []), ...given]));
  }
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
  for (const key of new Set([...givers, ...written.keys(), ...unused, ...asked.keys(), ...gets.keys(), ...away, ...[...calls].filter(([key, props]) => props.size > 0 && late.has(key)).map(([key]) => key), ...inner, ...late.keys(), ...unfed.keys(), ...deep, ...holds, ...several.keys(), ...settled.keys(), ...ends, ...ids, ...heard.keys(), ...controls.keys(), ...[...hideable].filter(isTold)])) {
    const [file = "", name = ""] = key.split("\n");
    byFile.set(file, (byFile.get(file) ?? new Map<string, Place>()).set(name, { gives: givers.has(key), written: written.get(key) ?? new Set<number>(), unused: unused.has(key), asked: [...(asked.get(key) ?? [])].sort(), always: [...(always.get(key) ?? [])].sort(), calledWith: [...(calledWith.get(key) ?? [])].map(([prop, found]): [string, string[]] => [prop, [...found].map((context) => context.slice("context\n".length)).sort()]).sort(([one], [other]) => (one < other ? -1 : 1)), runs: [...(runs.get(key) ?? [])].sort(([one], [other]) => (one < other ? -1 : 1)), gets: gets.get(key) ?? new Set<string>(), inner: inner.has(key), linked: inner.has(key) && roots.has(key), late: late.has(key), lateBy: late.get(key), unfed: unfed.has(key), deep: deep.has(key), holds: holds.has(key), hideable: hideable.has(key), several: [...(several.get(key)?.values() ?? [])], ...(settled.get(key) ?? { apart: [], through: [], split: new Map() }), rowed: rowed.has(key), ends: ends.has(key), ids: ids.has(key), again: again.has(key), controls: controls.get(key) ?? new Map(), away: away.has(key), calls: calls.get(key) ?? new Set(), heard: heard.get(key), filled: filled.has(key) }));
  }
  return byFile;
}

// A first value that a component provides is still to come where the build renders the component late, so its readers take it then.
export function followSite(modules: ReadonlyMap<string, ModulePasses>, find: Find, given: SitePasses & Reached, tell: () => void = () => undefined): SitePasses & Reached & { places: ReadonlyMap<string, Places> } {
  const giving = [...modules].flatMap(([file, { provides }]) => [...provides].flatMap(([name, found]) => (found.some(({ fields }) => fields.some(({ first }) => first.length > 0)) ? [{ file, name }] : [])));
  let found = given;
  for (let size = 0; ; ) {
    tell();
    const places = followPlaces(modules, find, found);
    tell();
    const late = new Set(giving.filter(({ file, name }) => places.get(file)?.get(name)?.late === true).map(({ file, name }) => keyOf(file, name)));
    if (late.size <= size) return { ...found, places };
    size = late.size;
    found = followPasses(modules, find, late);
  }
}
