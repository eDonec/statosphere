import { createHash } from "node:crypto";
import { isBuiltin } from "node:module";
import { posix, resolve } from "node:path";
import type { Metafile, OutputFile } from "esbuild";
import { toRootPath } from "../compiler/plugin.ts";
import { readVlq, writeVlq } from "../compiler/sourcemap.ts";
import { byCodeUnit } from "../router/routes.ts";
import { chunksOf } from "./run-order.ts";

interface Bundled {
  metafile: Metafile;
  outputFiles: OutputFile[];
}

type Output = Metafile["outputs"][string];

const script = /\.m?js$/;
const hashed = /-[A-Z0-9]{8}(\.m?js)$/;
const named = /(["'`])(\.{1,2}\/[^"'`\n]*?-[A-Z0-9]{8}\.m?js)\1/g;
const mapName = /(\/\/# sourceMappingURL=)(\S+)\.map(\s*)$/;
const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

const escaped = (text: string): string => text.replaceAll(/[\\^$.*+?()[\]{}|]/g, "\\$&");
const isStatic = ({ kind }: { kind: string }): boolean => kind === "import-statement";
const isChunkOf = ({ outputs }: Pick<Metafile, "outputs">, one: string): boolean => one.startsWith("./") && one.slice(2) in outputs;
const hashOf = (text: string): string => [...createHash("sha256").update(text).digest().subarray(0, 8)].map((byte) => letters[byte % 32]).join("");
const from = (output: string, path: string): string => {
  const way = posix.relative(posix.dirname(output), path);
  return way.startsWith(".") ? way : `./${way}`;
};

interface Walked {
  order: ReadonlyMap<string, number>;
  imports: ReadonlyMap<string, readonly string[]>;
}

export function walkFrom({ inputs, outputs }: Metafile, starts: readonly string[], isAll = false): Walked {
  const chunkOf = chunksOf({ inputs, outputs });
  const order = new Map<string, number>();
  const imports = new Map<string, Set<string>>();
  const seen = new Set<string>();
  const ask = (chunk: string | undefined, one: string): void => {
    if (chunk !== undefined) imports.set(chunk, (imports.get(chunk) ?? new Set()).add(one));
  };
  const run = (module: string, from: string | undefined): void => {
    const own = chunkOf.get(module);
    if (own !== undefined && own !== from) ask(from, `./${own}`);
    const key = own === undefined ? `${from}\n${module}` : module;
    if (seen.has(key)) return;
    seen.add(key);
    const all = inputs[module]?.imports ?? [];
    for (const { path, external, with: given } of all.filter(isStatic)) {
      if (external !== true) run(path, own ?? from);
      else if (given === undefined && !isBuiltin(path)) ask(own ?? from, path);
    }
    if (!order.has(module)) order.set(module, order.size);
    if (isAll) for (const { path, kind, external } of all) if (kind === "dynamic-import" && external !== true) run(path, undefined);
  };
  for (const start of starts) run(start, undefined);
  for (const [output, { entryPoint, inputs: own }] of Object.entries(outputs)) {
    const chunk = entryPoint === undefined || entryPoint in own || !order.has(entryPoint) ? undefined : chunkOf.get(entryPoint);
    if (chunk !== undefined && script.test(output)) imports.set(output, new Set([`./${chunk}`]));
  }
  return { order, imports: new Map([...imports].map(([output, wanted]) => [output, [...wanted].filter((one) => isChunkOf({ outputs }, one) || (outputs[output]?.imports ?? []).some((other) => other.external === true && isStatic(other) && other.path === one))])) };
}

function startsOf({ inputs, outputs }: Metafile, first: string | undefined): string[] {
  const imported = new Set(Object.values(inputs).flatMap(({ imports }) => imports.map(({ path }) => path)));
  const entries = Object.values(outputs).flatMap(({ entryPoint }) => entryPoint ?? []);
  return [...(first === undefined ? [] : [first]), ...entries.filter((entry) => !imported.has(entry)), ...entries];
}

interface Sorted {
  text: string;
  lines: readonly number[];
}

const keyOf = ({ entryPoint = "", inputs }: Output): string => [entryPoint, ...Object.keys(inputs).sort()].join("\n");

export function asWritten<Result extends Bundled>(result: Result, root: string, spaced: Bundled = result): Result {
  const texts = new Map(spaced.outputFiles.map((file) => [toRootPath(root, file.path), file]));
  const found = new Map(Object.entries(spaced.metafile.outputs).map(([output, meta]) => [keyOf(meta), texts.get(output)]));
  const inputsOf = (output: string, meta: Output): Output["inputs"] => {
    if (!script.test(output) || Object.keys(meta.inputs).length < 2) return meta.inputs;
    const rows = (found.get(keyOf(meta))?.text ?? "").split("\n").filter((row) => row.startsWith("// "));
    const places = new Map<string, number>();
    for (const row of rows) if (!places.has(row.slice(3))) places.set(row.slice(3), places.size);
    return Object.fromEntries(Object.entries(meta.inputs).sort(([a], [b]) => (places.get(a) ?? Infinity) - (places.get(b) ?? Infinity) || 0));
  };
  return { ...result, metafile: { ...result.metafile, outputs: Object.fromEntries(Object.entries(result.metafile.outputs).map(([output, meta]) => [output, { ...meta, inputs: inputsOf(output, meta) }])) } };
}

function sorted(text: string, modules: readonly string[], order: ReadonlyMap<string, number>): Sorted | undefined {
  const known = new Map(modules.map((module) => [`// ${module}`, order.get(module) ?? 0]));
  const rows = text.split("\n");
  const starts = rows.flatMap((row, at) => (known.has(row) ? [{ at, place: known.get(row) ?? 0 }] : []));
  const last = rows.findLastIndex((row) => row.startsWith("export {"));
  const end = last > (starts.at(-1)?.at ?? 0) ? last : rows.length;
  const parts = starts.flatMap(({ at, place }, index) => {
    const own = Array.from({ length: (starts[index + 1]?.at ?? end) - at }, (_, row) => at + row);
    const isNamespace = /^var [\w$]+ = \{\};$/.test(rows[at + 1] ?? "") && /^__export\w*\(/.test(rows[at + 2] ?? "");
    const close = isNamespace ? own.find((row) => row > at + 1 && /^(?:__export.*)?\}\);$/.test(rows[row] ?? "")) : undefined;
    return close === undefined ? [{ place, lines: own }] : [{ place: -1, lines: own.filter((row) => row > at && row <= close) }, { place, lines: own.filter((row) => row === at || row > close) }];
  });
  const wanted = [...parts].sort((a, b) => a.place - b.place);
  if (wanted.every((part, at) => part === parts[at])) return undefined;
  const all = [...rows.keys()];
  const lines = [...all.slice(0, starts[0]?.at), ...wanted.flatMap((part) => part.lines), ...all.slice(end)];
  return { text: lines.map((line) => rows[line]).join("\n"), lines };
}

function reachedFrom(start: string, next: (output: string) => readonly string[]): string[] {
  const seen = new Set([start]);
  for (const output of seen) for (const one of next(output)) seen.add(one);
  return [...seen].sort(byCodeUnit);
}

interface Change {
  inputs?: Output["inputs"];
  mark: string;
  first: readonly string[];
  text: (text: string) => string;
}

function changed<Result extends Bundled>(result: Result, root: string, changes: ReadonlyMap<string, Change>): Result & { nameOf: (output: string) => string } {
  const { metafile, outputFiles } = result;
  const isChunk = (one: string): boolean => isChunkOf(metafile, one);
  const next = (output: string): string[] => [...(changes.get(output)?.first ?? []).filter(isChunk).map((one) => one.slice(2)), ...(metafile.outputs[output]?.imports ?? []).filter(({ path }) => path in metafile.outputs).map(({ path }) => path)];
  const renamed = new Map<string, string>();
  for (const output of Object.keys(metafile.outputs)) {
    if (!hashed.test(output)) continue;
    const reached = reachedFrom(output, next);
    if (!reached.some((one) => changes.has(one))) continue;
    renamed.set(output, output.replace(hashed, `-${hashOf([output, ...reached.map((one) => `${one} ${changes.get(one)?.mark ?? ""}`)].join("\n"))}$1`));
  }
  const nameOf = (output: string): string => renamed.get(output) ?? (output.endsWith(".map") ? `${renamed.get(output.slice(0, -4)) ?? output.slice(0, -4)}.map` : output);
  const importsOf = (output: string, meta: Output): Output["imports"] => {
    const first = (changes.get(output)?.first ?? []).map((one) => (isChunk(one) ? { path: nameOf(one.slice(2)), kind: "import-statement" as const } : { path: one, kind: "import-statement" as const, external: true }));
    const known = new Set(first.map(({ path }) => path));
    return [...first, ...meta.imports.map((one) => ({ ...one, path: one.external === true ? one.path : nameOf(one.path) })).filter((one) => !isStatic(one) || !known.has(one.path))];
  };
  const outputs = Object.fromEntries(Object.entries(metafile.outputs).map(([output, meta]) => [nameOf(output), { ...meta, inputs: changes.get(output)?.inputs ?? meta.inputs, imports: importsOf(output, meta) }]));
  const files = outputFiles.map((file) => {
    const output = toRootPath(root, file.path);
    const change = changes.get(output);
    const before = file.text;
    const text = script.test(output)
      ? (change?.text(before) ?? before)
          .replace(named, (whole, quote: string, path: string) => {
            const to = renamed.get(posix.join(posix.dirname(output), path));
            return to === undefined ? whole : quote + path.slice(0, path.lastIndexOf("/") + 1) + posix.basename(to) + quote;
          })
          .replace(mapName, (_whole, start: string, _path: string, end: string) => `${start}${posix.basename(nameOf(output))}.map${end}`)
      : (changes.get(output)?.text(before) ?? before);
    return text === before && nameOf(output) === output ? file : { path: resolve(root, nameOf(output)), text, hash: file.hash, contents: Buffer.from(text) };
  });
  return { ...result, metafile: { ...metafile, outputs }, outputFiles: files, nameOf };
}

export function inSourceOrder<Result extends Bundled>(bundled: Result, root: string, start?: string): Result & { lines: ReadonlyMap<string, readonly number[]> } {
  const result = asWritten(bundled, root);
  const { metafile, outputFiles } = result;
  const { order, imports } = walkFrom(metafile, startsOf(metafile, start), true);
  const texts = new Map(outputFiles.map((file) => [toRootPath(root, file.path), file]));
  const isThere = (output: string, one: string): boolean => isChunkOf(metafile, one) || new RegExp(`^(?:import |\\} from )${escaped(JSON.stringify(one))};`, "m").test(texts.get(output)?.text ?? "");
  const wanted = new Map([...imports].map(([output, all]) => [output, all.filter((one) => isThere(output, one))] as const).filter(([output, all]) => {
    const now = (metafile.outputs[output]?.imports ?? []).filter(isStatic).map(({ path, external }) => (external === true ? path : `./${path}`));
    return all.some((one, at) => now[at] !== one);
  }));
  const cycles = new Map(Object.entries(metafile.outputs).flatMap(([output, meta]) => {
    const modules = Object.keys(meta.inputs);
    const one = script.test(output) && modules.length > 1 ? sorted(texts.get(output)?.text ?? "", modules, order) : undefined;
    return one === undefined ? [] : [[output, one] as const];
  }));
  if (wanted.size === 0 && cycles.size === 0) return { ...result, lines: new Map() };
  const changes = new Map([...new Set([...wanted.keys(), ...cycles.keys()])].map((output) => {
    const first = wanted.get(output) ?? [];
    const cycle = cycles.get(output);
    const statements = first.map((one) => `import ${JSON.stringify(isChunkOf(metafile, one) ? from(output, one.slice(2)) : one)};`).join("");
    const { inputs = {} } = metafile.outputs[output] ?? {};
    return [output, { inputs: cycle === undefined ? inputs : Object.fromEntries(Object.entries(inputs).sort(([a], [b]) => (order.get(a) ?? 0) - (order.get(b) ?? 0))), mark: [...first, ...(cycle?.lines ?? [])].join(" "), first, text: (text: string) => statements + (cycle?.text ?? text) }];
  }));
  const { nameOf, ...made } = changed(result, root, changes);
  return { ...(made as unknown as Result), lines: new Map([...cycles].map(([output, { lines }]) => [nameOf(output), lines])) };
}

const statement = /\s*import\b\s*(?:[^"';()]*?\bfrom\s*)?"([^"]*)";?/y;

function headOf(text: string): { statements: { text: string; path: string }[]; end: number } {
  const statements: { text: string; path: string }[] = [];
  let end = 0;
  for (;;) {
    statement.lastIndex = end;
    const found = statement.exec(text);
    if (found === null) return { statements, end };
    statements.push({ text: found[0], path: found[1] as string });
    end = statement.lastIndex;
  }
}

function moved(map: string, line: number, before: number, by: number): string {
  if (by === 0) return map;
  const { mappings, ...rest } = JSON.parse(map) as { mappings: string };
  const lines = mappings.split(";");
  let column = 0;
  let isDone = false;
  lines[line] = (lines[line] ?? "").split(",").map((segment) => {
    const { value, length } = readVlq(segment);
    column += value;
    if (isDone || segment === "" || column < before) return segment;
    isDone = true;
    return writeVlq(value + by) + segment.slice(length);
  }).join(",");
  return JSON.stringify({ ...rest, mappings: lines.join(";") });
}

export function withImports<Result extends Bundled>(result: Result, root: string, imports: ReadonlyMap<string, readonly string[]>): Result {
  if (imports.size === 0) return result;
  const texts = new Map(result.outputFiles.map((file) => [toRootPath(root, file.path), file.text]));
  const changes = new Map<string, Change>();
  for (const [output, all] of imports) {
    const text = texts.get(output) ?? "";
    const { statements, end } = headOf(text);
    const known = new Map(statements.map((one) => [posix.join(posix.dirname(output), one.path), one.text]));
    const start = /^\s*/.exec(text)?.[0] ?? "";
    const head = start + all.map((one) => known.get(one)?.trimStart() ?? `import${JSON.stringify(from(output, one))};`).join(statements[1] === undefined ? "" : (/^\s*/.exec(statements[1].text)?.[0] ?? ""));
    const first = all.map((one) => `./${one}`);
    changes.set(output, { mark: all.join(" "), first, text: (whole) => head + whole.slice(end) });
    const map = texts.get(`${output}.map`);
    const line = text.slice(0, end).split("\n").length - 1;
    const width = (part: string): number => part.length - (part.lastIndexOf("\n") + 1);
    if (map !== undefined && head.split("\n").length - 1 === line) changes.set(`${output}.map`, { mark: "", first: [], text: (whole) => moved(whole, line, width(text.slice(0, end)), width(head) - width(text.slice(0, end))) });
  }
  const { nameOf: _nameOf, ...made } = changed(result, root, changes);
  return made as unknown as Result;
}

export const apartPrefix = "stato:apart/";
export const oncePrefix = "stato:once/";

const isOurs = (entryPoint = ""): boolean => entryPoint.startsWith(apartPrefix) || entryPoint.startsWith(oncePrefix);

export function withoutApart<Result extends Bundled>(result: Result): Result {
  const left = Object.entries(result.metafile.outputs).flatMap(([output, { entryPoint }]) => (isOurs(entryPoint) ? [output, `${output}.map`] : []));
  if (left.length === 0) return result;
  const outputs = Object.fromEntries(Object.entries(result.metafile.outputs).filter(([output]) => !left.includes(output)));
  return { ...result, metafile: { ...result.metafile, outputs }, outputFiles: result.outputFiles.filter(({ path }) => !left.some((one) => path.split("\\").join("/").endsWith(`/${one}`))) };
}
