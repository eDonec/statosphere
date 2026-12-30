import type { Metafile } from "esbuild";
import type { Diagnostic } from "../compiler/diagnostics/index.ts";
import ss2020 from "../compiler/diagnostics/ss2020.ts";
import { variantSuffix } from "../compiler/plugin.ts";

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

export function orderOf(metafile: Metafile, wantsFrom: (entry: string) => ReadonlyMap<string, readonly string[]>, isSeen: (module: string) => boolean): Order {
  const { inputs, outputs } = metafile;
  const chunkOf = chunksOf(metafile);
  const cycles = cyclesOf(metafile);
  const imports = new Map<string, readonly string[]>();
  const now = (output: string): readonly string[] => imports.get(output) ?? (outputs[output]?.imports ?? []).filter((one) => isStatic(one) && one.external !== true).map(({ path }) => path);
  const chunks = (output: string): string[] => walked(output, now);
  const entries = Object.entries(outputs).flatMap(([output, { entryPoint }]) => (entryPoint === undefined || !script.test(output) ? [] : [{ output, wanted: walked(entryPoint, (module) => (inputs[module]?.imports ?? []).filter((one) => isStatic(one) && one.external !== true).map(({ path }) => path)) }]));
  const entryOf = (output: string): string => outputs[output]?.entryPoint ?? "";
  const wrong = (): { output: string; modules: string[] }[] =>
    entries.flatMap(({ output, wanted }) => {
      const actual = chunks(output).flatMap((chunk) => Object.keys(outputs[chunk]?.inputs ?? {}));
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

const staticOf = (all: readonly { path: string; kind: string; external?: boolean }[]): string[] => all.filter((one) => isStatic(one) && one.external !== true).map(({ path }) => path);

export const chunksRun = ({ outputs }: Metafile, output: string): string[] => walked(output, (chunk) => staticOf(outputs[chunk]?.imports ?? []));

export function placesFrom({ inputs }: Metafile, starts: readonly string[]): ReadonlyMap<string, number> {
  const order = starts.flatMap((start) => walked(start, (module) => staticOf(inputs[module]?.imports ?? [])));
  return new Map([...new Set(order)].map((module, at) => [module, at]));
}

export function runTooEarly(metafile: Metafile, isSeen: (module: string) => boolean, isStart: (entry: string) => boolean = () => true): Diagnostic[] {
  const { inputs, outputs } = metafile;
  const found = new Map<string, Diagnostic>();
  for (const [output, { entryPoint }] of Object.entries(outputs)) {
    if (entryPoint === undefined || !script.test(output) || !isStart(entryPoint)) continue;
    const wanted = walked(entryPoint, (module) => staticOf(inputs[module]?.imports ?? []));
    const actual = chunksRun(metafile, output).flatMap((chunk) => Object.keys(outputs[chunk]?.inputs ?? {}));
    const place = placesOf(actual, new Map());
    const out = outOf(wanted, actual, new Map()).filter(isSeen);
    const first = out.find((one, at) => out.slice(at + 1).some((other) => (place.get(other) as number) < (place.get(one) as number)));
    const second = first === undefined ? undefined : out.slice(out.indexOf(first) + 1).find((one) => (place.get(one) as number) < (place.get(first) as number));
    if (first === undefined || second === undefined) continue;
    const names = [first, second].map((one) => one.replace(variantSuffix, "")) as [string, string];
    const args = ["", "", undefined, undefined, undefined, undefined, undefined, undefined, undefined, names] as const;
    found.set(names.join("\n"), { code: ss2020.code, severity: "warning", file: names[0], start: 0, end: 0, message: ss2020.message(...args), fix: ss2020.fix(...args) });
  }
  return [...found.values()];
}
