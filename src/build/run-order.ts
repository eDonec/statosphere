import type { Metafile } from "esbuild";
import type { Diagnostic } from "../compiler/diagnostics/index.ts";
import ss2021 from "../compiler/diagnostics/ss2021.ts";
import { startPrefix, variantSuffix } from "../compiler/plugin.ts";

const script = /\.m?js$/;
const isStatic = ({ kind }: { kind: string }): boolean => kind === "import-statement";

export const chunksOf = ({ outputs }: Metafile): ReadonlyMap<string, string> => new Map(Object.entries(outputs).flatMap(([output, meta]) => (script.test(output) ? Object.keys(meta.inputs).map((input) => [input, output] as const) : [])));

function walked(start: string, next: (one: string) => readonly string[]): string[] {
  const seen = new Set<string>();
  const order: string[] = [];
  const go = (one: string): void => {
    if (seen.has(one)) return;
    seen.add(one);
    for (const other of next(one)) go(other);
    order.push(one);
  };
  go(start);
  return order;
}

function cyclesOf({ inputs }: Metafile): ReadonlyMap<string, string> {
  const next = (module: string): string[] => (inputs[module]?.imports ?? []).filter((one) => isStatic(one) && one.external !== true && one.path in inputs).map(({ path }) => path);
  const back = new Map<string, string[]>();
  const order: string[] = [];
  const seen = new Set<string>();
  const go = (module: string): void => {
    if (seen.has(module)) return;
    seen.add(module);
    for (const one of next(module)) {
      back.set(one, [...(back.get(one) ?? []), module]);
      go(one);
    }
    order.push(module);
  };
  for (const module of Object.keys(inputs)) go(module);
  const unit = new Map<string, string>();
  for (const start of order.reverse()) {
    const open = unit.has(start) ? [] : [start];
    for (const module of open) {
      if (unit.has(module)) continue;
      unit.set(module, start);
      open.push(...(back.get(module) ?? []).filter((one) => !unit.has(one)));
    }
  }
  return unit;
}

function placesOf(actual: readonly string[], unitOf: ReadonlyMap<string, string>): ReadonlyMap<string, number> {
  const place = new Map<string, number>();
  for (const [at, module] of actual.entries()) {
    const unit = unitOf.get(module) ?? module;
    const first = place.get(unit) ?? at;
    place.set(unit, first).set(module, first);
  }
  return place;
}

const outOf = (wanted: readonly string[], actual: readonly string[], unitOf: ReadonlyMap<string, string>): string[] => {
  const place = placesOf(actual, unitOf);
  const all = wanted.filter((module) => place.has(module));
  const at = (index: number): number => place.get(all[index] as string) as number;
  const found = new Set<string>();
  for (let index = 0, most = -1; index < all.length; index++) {
    if (at(index) < most) found.add(all[index] as string);
    most = Math.max(most, at(index));
  }
  for (let index = all.length - 1, least = Infinity; index >= 0; index--) {
    if (at(index) > least) found.add(all[index] as string);
    least = Math.min(least, at(index));
  }
  return all.filter((module) => found.has(module));
};

export interface Order {
  imports: ReadonlyMap<string, readonly string[]>;
  apart: readonly string[];
}

const isInside = ({ external }: { external?: boolean }): boolean => external !== true;
const staticOf = (all: readonly { path: string; kind: string; external?: boolean }[]): string[] => all.filter((one) => isStatic(one) && isInside(one)).map(({ path }) => path);
const staticIn = ({ outputs }: Metafile, output: string): string[] => staticOf(outputs[output]?.imports ?? []);

function wrappedIn({ inputs }: Metafile, more: readonly string[] = []): ReadonlySet<string> {
  const all = Object.entries(inputs);
  const wrapped = new Set([...more, ...all.filter(([, { format }]) => format === "cjs").map(([module]) => module), ...all.flatMap(([, { imports }]) => imports.filter((one) => one.kind === "require-call" && isInside(one)).map(({ path }) => path))]);
  for (const module of wrapped) for (const path of staticOf(inputs[module]?.imports ?? [])) wrapped.add(path);
  return wrapped;
}

function runsIn(metafile: Metafile, more: readonly string[] = []): (output: string, next?: (chunk: string) => readonly string[]) => string[] {
  const { inputs, outputs } = metafile;
  const wrapped = wrappedIn(metafile, more);
  const chunkOf = chunksOf(metafile);
  return (output, next = (chunk) => staticIn(metafile, chunk)) => {
    const seen = new Set<string>();
    const order: string[] = [];
    const run = (module: string): void => {
      if (seen.has(module)) return;
      seen.add(module);
      const { imports = [], format } = inputs[module] ?? {};
      for (const one of imports) if (isInside(one) && (isStatic(one) || (format === "cjs" && one.kind === "require-call")) && wrapped.has(one.path)) run(one.path);
      if (chunkOf.has(module)) order.push(module);
    };
    for (const chunk of walked(output, next)) for (const module of Object.keys(outputs[chunk]?.inputs ?? {})) if (!wrapped.has(module)) run(module);
    const { entryPoint } = outputs[output] ?? {};
    if (entryPoint !== undefined && wrapped.has(entryPoint)) run(entryPoint);
    return order;
  };
}

const wantedFrom = ({ inputs }: Metafile, entry: string): string[] => walked(entry, (module) => staticOf(inputs[module]?.imports ?? []));

export function orderOf(metafile: Metafile, wantsFrom: (entry: string) => ReadonlyMap<string, readonly string[]>, isSeen: (module: string) => boolean): Order {
  const { outputs } = metafile;
  const runs = runsIn(metafile);
  const chunkOf = chunksOf(metafile);
  const cycles = cyclesOf(metafile);
  const imports = new Map<string, readonly string[]>();
  const now = (output: string): readonly string[] => imports.get(output) ?? staticIn(metafile, output);
  const chunks = (output: string): string[] => walked(output, now);
  const entries = Object.entries(outputs).flatMap(([output, { entryPoint }]) => (entryPoint === undefined || !script.test(output) ? [] : [{ output, wanted: wantedFrom(metafile, entryPoint) }]));
  const entryOf = (output: string): string => outputs[output]?.entryPoint ?? "";
  const wrong = (): { output: string; modules: string[] }[] =>
    entries.flatMap(({ output, wanted }) => {
      const actual = runs(output, now);
      const involved = new Set(outOf(wanted, actual, cycles).filter(isSeen));
      const modules = involved.size === 0 ? [] : outOf(wanted.filter((module) => involved.has(module)), actual, cycles);
      return modules.length === 0 ? [] : [{ output, modules }];
    });
  for (const isAdding of [false, true]) {
    for (const { output, modules } of wrong()) {
      const wants = wantsFrom(entryOf(output));
      const needed = new Set(modules.map((module) => chunkOf.get(module)));
      for (const chunk of chunks(output)) {
        const before = now(chunk);
        const first = (wants.get(chunk) ?? []).filter((one) => before.includes(one) || (isAdding && chunks(one).some((reached) => needed.has(reached))));
        const after = [...first, ...before.filter((one) => !first.includes(one))];
        if (after.some((one, at) => one !== before[at])) imports.set(chunk, after);
      }
    }
  }
  return { imports, apart: [...new Set(wrong().flatMap(({ modules }) => modules))].sort() };
}

export const chunksRun = (metafile: Metafile, output: string): string[] => walked(output, (chunk) => staticIn(metafile, chunk));

export function startedBy(metafile: Metafile, output: string): { modules: readonly string[]; chunks: ReadonlyMap<string, readonly string[]> } {
  const wrapped = wrappedIn(metafile);
  return { modules: runsIn(metafile)(output), chunks: new Map(chunksRun(metafile, output).map((chunk) => [chunk, Object.keys(metafile.outputs[chunk]?.inputs ?? {}).filter((module) => !wrapped.has(module))])) };
}

export function placesFrom({ inputs }: Metafile, starts: readonly string[]): ReadonlyMap<string, number> {
  const order = starts.flatMap((start) => walked(start, (module) => staticOf(inputs[module]?.imports ?? [])));
  return new Map([...new Set(order)].map((module, at) => [module, at]));
}

export interface Swap {
  entry: string;
  first: string;
  second: string;
}

type Pair = Pick<Swap, "first" | "second">;

function pairsOf(wanted: readonly string[], actual: readonly string[], isSeen: (module: string) => boolean): Pair[] {
  const place = placesOf(actual, new Map());
  const out = outOf(wanted, actual, new Map()).filter(isSeen);
  return out.flatMap((first, at) => out.slice(at + 1).flatMap((second) => ((place.get(second) as number) < (place.get(first) as number) ? [{ first, second }] : [])));
}

function named(pairs: readonly Pair[], cycles: ReadonlyMap<string, string>): Pair[] {
  const unitsOf = ({ first, second }: Pair): string[] => [first, second].map((one) => cycles.get(one) ?? one);
  const isWithin = (pair: Pair): boolean => new Set(unitsOf(pair)).size === 1;
  const told = new Set<string>();
  return [...pairs.filter(isWithin), ...pairs.filter((pair) => !isWithin(pair))].filter((pair) => {
    const units = unitsOf(pair);
    if (units.some((unit) => told.has(unit))) return false;
    for (const unit of units) told.add(unit);
    return true;
  });
}

export function swapsIn(metafile: Metafile, isSeen: (module: string) => boolean, isStart: (entry: string) => boolean = () => true): Swap[] {
  const runs = runsIn(metafile);
  const cycles = cyclesOf(metafile);
  return Object.entries(metafile.outputs).flatMap(([output, { entryPoint }]) =>
    entryPoint === undefined || !script.test(output) || !isStart(entryPoint) ? [] : named(pairsOf(wantedFrom(metafile, entryPoint), runs(output), isSeen), cycles).map((pair) => ({ entry: entryPoint, ...pair })));
}

export function wrapFor(metafile: Metafile, swaps: readonly Swap[], isSeen: (module: string) => boolean, waits: (module: string) => boolean): string[] {
  const outputOf = new Map(Object.entries(metafile.outputs).flatMap(([output, { entryPoint }]) => (entryPoint === undefined ? [] : [[entryPoint, output] as const])));
  const cycles = cyclesOf(metafile);
  const canWrap = (module: string): boolean => !module.startsWith(startPrefix) && !wantedFrom(metafile, module).some(waits);
  const unitOf = (module: string): string => cycles.get(module) ?? module;
  const keyOf = ({ first, second }: Pair): string => (unitOf(first) === unitOf(second) ? `${first}\n${second}` : `${unitOf(first)}\n${unitOf(second)}`);
  let own: ReadonlySet<string> = new Set();
  for (const entry of new Set(swaps.map((swap) => swap.entry))) {
    const wanted = wantedFrom(metafile, entry);
    const pairsWith = (functions: ReadonlySet<string>): Pair[] => pairsOf(wanted, runsIn(metafile, [...functions])(outputOf.get(entry) as string), isSeen);
    const around = ({ first, second }: Pair, functions: ReadonlySet<string>): string[] => {
      const wrapped = wrappedIn(metafile, [...functions]);
      const units = [unitOf(first), unitOf(second)];
      const next = wanted.filter((one) => units.includes(unitOf(one)) && !wrapped.has(one));
      const above = wanted.filter((one) => !wrapped.has(one) && one !== entry && staticOf(metafile.inputs[one]?.imports ?? []).some((path) => path === first || path === second || functions.has(path)));
      return (next.length > 0 ? next : above).filter(canWrap);
    };
    const solved = (pair: Pair, before: ReadonlySet<string>): ReadonlySet<string> | undefined => {
      const trial = new Set(own);
      for (;;) {
        const now = pairsWith(trial);
        const next = now.find((one) => keyOf(one) === keyOf(pair)) ?? now.find((one) => !before.has(`${one.first}\n${one.second}`));
        if (next === undefined) return trial;
        const more = around(next, trial);
        if (more.length === 0) return undefined;
        for (const module of more) trial.add(module);
      }
    };
    const left = new Set<string>();
    for (;;) {
      const now = pairsWith(own);
      const pair = now.find((one) => !left.has(keyOf(one)));
      if (pair === undefined) break;
      const trial = solved(pair, new Set(now.map(({ first, second }) => `${first}\n${second}`)));
      if (trial === undefined) left.add(keyOf(pair));
      else own = trial;
    }
  }
  return [...own].sort();
}

export function namedSwaps(swaps: readonly Swap[]): Diagnostic[] {
  const found = new Map<string, Diagnostic>();
  for (const swap of swaps) {
    const [first, second] = [swap.first, swap.second].map((one) => one.replace(variantSuffix, "")) as [string, string];
    found.set(`${first}\n${second}`, { code: ss2021.code, severity: ss2021.severity, file: first, start: 0, end: 0, message: ss2021.message(first, second), fix: ss2021.fix(first, second) });
  }
  return [...found.values()];
}

export const withoutWaits = (metafile: Metafile, entries: readonly string[], waits: (module: string) => boolean): string[] => entries.filter((entry) => !wantedFrom(metafile, entry).some(waits));
