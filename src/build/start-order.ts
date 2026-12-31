import type { LibraryManifest } from "./library-manifest.ts";

export interface Start {
  runs: readonly string[];
  apart: readonly string[];
}

export interface Arranged {
  first: readonly string[];
  apart: ReadonlySet<string>;
}

export interface Places {
  component(id: string): number | undefined;
  module(file: string): number | undefined;
}

type Components = readonly { id: string; load: string }[];

export function arranged(components: Components, urlOf: (id: string) => string | undefined, startOf: (url: string) => Start, places: () => Places): Arranged {
  const eager = new Map<string, string>();
  const apart = new Set<string>();
  for (const { id, load } of components) {
    const url = urlOf(id);
    if (url === undefined) continue;
    if (load !== "eager") for (const one of startOf(url).apart) apart.add(one);
    else if (!eager.has(url)) eager.set(url, id);
  }
  const modulesOf = (urls: Iterable<string>): string[] => [...new Set([...urls].flatMap((url) => startOf(url).runs))];
  if ([...eager.keys()].filter((url) => startOf(url).runs.length > 0).length < 2) return { first: [], apart };
  const { component, module } = places();
  const place = (id: string): number => component(id) ?? Number.MAX_SAFE_INTEGER;
  const byPlace = [...eager].sort(([, a], [, b]) => place(a) - place(b)).map(([url]) => url);
  const placesOf = (modules: readonly string[]): number[] => modules.flatMap((one) => module(one) ?? []);
  const turnsIn = (urls: readonly string[]): number => {
    const all = placesOf(modulesOf(urls));
    return all.reduce((sum, one, at) => sum + all.slice(at + 1).filter((later) => later < one).length, 0);
  };
  const byModule = (): string[] => {
    const left = [...byPlace];
    const ran = new Set<string>();
    const turnedBy = (url: string): number => {
      const own = startOf(url).runs.filter((one) => !ran.has(one));
      const rest = placesOf(modulesOf(left).filter((one) => !ran.has(one) && !own.includes(one)));
      return placesOf(own).reduce((sum, place) => sum + rest.filter((one) => one < place).length, 0);
    };
    const order: string[] = [];
    while (left.length > 0) {
      const url = left.reduce((best, one) => (turnedBy(one) < turnedBy(best) ? one : best));
      left.splice(left.indexOf(url), 1);
      order.push(url);
      for (const one of startOf(url).runs) ran.add(one);
    }
    return order;
  };
  const turns = turnsIn(byPlace);
  const other = turns === 0 ? byPlace : byModule();
  const first = turnsIn(other) < turns ? other : byPlace;
  return { first: modulesOf(first).join("\n") === modulesOf(eager.keys()).join("\n") ? [] : first, apart };
}

type Known = Pick<LibraryManifest, "components">;

const chunkIn = ({ components }: Known) => (id: string): string | undefined => (Object.hasOwn(components, id) ? components[id]?.chunk : undefined);

function startsIn({ components: known }: Known, components: Components): (chunk: string) => Start {
  const starts = new Map(components.flatMap(({ id }) => (Object.hasOwn(known, id) ? [[known[id]?.chunk, known[id]] as const] : [])));
  return (chunk) => ({ runs: starts.get(chunk)?.runs ?? [], apart: starts.get(chunk)?.apart ?? [] });
}

export function arrangedFor(library: Known, components: Components): Arranged {
  return arranged(components, chunkIn(library), startsIn(library, components), () => {
    const places = new Map(components.flatMap(({ id }) => (Object.hasOwn(library.components, id) ? [library.components[id]] : [])).flatMap((one) => (one?.runs ?? []).flatMap((file, at) => (one?.places?.[at] === undefined ? [] : [[file, one.places[at]] as const]))));
    return { component: (id) => library.components[id]?.place, module: (file) => places.get(file) };
  });
}

export function loadsFor(library: Known, components: Components, isMount: boolean): Loads {
  const all = isMount ? components.map(({ id }) => ({ id, load: "later" })) : components;
  return loadsIn(all, arrangedFor(library, all).first, chunkIn(library), startsIn(library, all), (id) => library.components[id]?.name ?? id);
}

export interface Loaded {
  name: string;
  runs: readonly string[];
}

export interface Loads {
  first: readonly Loaded[];
  later: readonly Loaded[];
}

export function loadsIn(components: Components, first: readonly string[], urlOf: (id: string) => string | undefined, startOf: (url: string) => Start, nameOf: (id: string) => string, isWhole = false): Loads {
  const all = components.flatMap(({ id, load }) => {
    const url = urlOf(id);
    return url === undefined ? [] : [{ name: nameOf(id), runs: startOf(url).runs, rank: Math.max(first.indexOf(url), 0), isFirst: isWhole || load === "eager" }];
  });
  return { first: all.filter(({ isFirst }) => isFirst).sort((a, b) => a.rank - b.rank), later: all.filter(({ isFirst }) => !isFirst) };
}

export interface Beside {
  change: string;
  reader: string;
  isSure: boolean;
}

export function bringsChange({ first, later }: Loads, change: string, reader: string): boolean {
  const reading = [...first, ...later].filter(({ runs }) => runs.includes(reader));
  return reading.length > 0 && reading.every(({ runs }) => runs.includes(change) && runs.indexOf(change) < runs.indexOf(reader));
}

export function turnedIn({ first, later }: Loads, change: string, reader: string, isChangedFirst: boolean): Beside | undefined {
  const holds = (file: string) => ({ runs }: Loaded): boolean => runs.includes(file);
  const all = [...first, ...later];
  const [changing, reading] = [all.filter(holds(change)), all.filter(holds(reader))];
  if (changing.length === 0 || reading.length === 0) return undefined;
  const order = [...new Set(first.flatMap(({ runs }) => runs))];
  const [changedAt, readAt] = [order.indexOf(change), order.indexOf(reader)];
  const known = (): boolean | undefined => {
    if (readAt >= 0) return changedAt >= 0 && changedAt < readAt;
    if (changedAt >= 0) return true;
    const before = reading.map(({ runs }) => runs.includes(change) && runs.indexOf(change) < runs.indexOf(reader));
    if (before.every(Boolean)) return true;
    return before.some(Boolean) || changing.some((one) => !reading.includes(one)) ? undefined : false;
  };
  const inBrowser = known();
  if (inBrowser === isChangedFirst) return undefined;
  const nameIn = (among: readonly Loaded[], other: readonly Loaded[]): string => (among.find((one) => !other.includes(one)) ?? (among[0] as Loaded)).name;
  if (inBrowser === undefined) return { change: nameIn(changing, reading), reader: nameIn(reading, changing), isSure: false };
  const [changes, reads] = [first.find(holds(change)), first.find(holds(reader))];
  if (changes === undefined && reads === undefined) return { change: (reading[0] as Loaded).name, reader: (reading[0] as Loaded).name, isSure: true };
  return { change: changes?.name ?? nameIn(changing, reading), reader: reads?.name ?? nameIn(reading, changing), isSure: true };
}
