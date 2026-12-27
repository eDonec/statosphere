import type { Fact } from "./facts.ts";
import type { Followed, ModulePasses, Target } from "./passes.ts";

// How the site uses a component: as the root of a live component, or with live props where they may have no value at build.
export interface Place {
  inner: boolean;
  // It is static itself, and stands between a live component and the one it returns.
  linked: boolean;
  late: boolean;
}

export type Places = ReadonlyMap<string, Place>;

type Find = (specifier: string, name: string, importer: string) => Fact | undefined;

const keyOf = (file: string, name: string): string => `${file}\n${name}`;

export function followPlaces(modules: ReadonlyMap<string, ModulePasses>, find: Find, followed: ReadonlyMap<string, Followed>): ReadonlyMap<string, Places> {
  const targetOf = (file: string, target: Target): string | undefined => {
    if ("local" in target) return keyOf(file, target.local);
    const fact = find(target.specifier, target.name, file);
    return fact?.kind === "component" ? keyOf(fact.file, fact.name) : undefined;
  };
  const isShared = (file: string, { specifier, name }: { specifier: string; name: string }): boolean => {
    const fact = find(specifier, name, file);
    return fact?.kind === "store" || (fact?.kind === "context" && fact.live);
  };
  const inner = new Set<string>();
  const late = new Set<string>();
  const roots = new Map<string, string>();
  const passes = new Map<string, { to: string; hidden: boolean }[]>();
  for (const [file, module] of modules) {
    for (const [name, { target, live, uses }] of module.roots) {
      const to = targetOf(file, target);
      if (to === undefined) continue;
      const key = keyOf(file, name);
      roots.set(key, to);
      if (live || followed.get(file)?.has(name) === true || uses.some((use) => isShared(file, use))) inner.add(to);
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
  const byFile = new Map<string, Map<string, Place>>();
  for (const key of new Set([...inner, ...late])) {
    const [file = "", name = ""] = key.split("\n");
    byFile.set(file, (byFile.get(file) ?? new Map<string, Place>()).set(name, { inner: inner.has(key), linked: inner.has(key) && roots.has(key), late: late.has(key) }));
  }
  return byFile;
}
