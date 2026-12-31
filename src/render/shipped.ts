import { type LibraryManifest, placeOf } from "../build/library-manifest.ts";
import type { Usage } from "../build/protocol.ts";
import type { Diagnostic } from "../compiler/diagnostics/index.ts";
import ss2022 from "../compiler/diagnostics/ss2022.ts";
import ss2023 from "../compiler/diagnostics/ss2023.ts";
import { type Contents, contentsOf, current, isAlike, isGrown, isHeld, keyOf, type Look, lookedAt, type Moved, nextLook, type Own, type Statement, whenOf } from "./changed.ts";
import { comparison, readFrom } from "./comparison.ts";
import { isFinished, isPlain, isRead, partLeft, plainIn, type Reading, sameIn, shapeIn, whole } from "./readings.ts";

interface Shipped {
  own: Own;
  first: Contents;
  last: Contents;
  statements: Statement[];
  since: Look;
  time?: number;
}

const shipped = new Map<string, Map<string, Shipped>>();

export function $noted(library: string, file: string, name: string, read: () => unknown, start: number, end: number, isCache: boolean): void {
  comparison.of = changedIn;
  const own = { read, value: current({ read }), start, end, isCache };
  const first = contentsOf(own);
  const names = shipped.get(library) ?? new Map<string, Shipped>();
  shipped.set(library, names.set(keyOf({ file, name }), { own, first, last: first, statements: [], since: lookedAt(), ...(isPlain(own) ? { time: lookedAt().count } : {}) }));
}

export function $passed(library: string, file: string, start: number, end: number, declares: readonly string[], isWhole: boolean, isMeant = false, waited = false): void {
  const now = nextLook(waited);
  for (const one of shipped.get(library)?.values() ?? []) {
    const since = one.since;
    one.since = now;
    if (isAlike(one.last, one.own)) continue;
    one.statements.push({ file, start, end, declares, isWhole, isMeant, ...whenOf(since, now), same: sameIn(one.last, one.own) });
    one.last = contentsOf(one.own);
  }
}

interface ShippedMove extends Omit<Moved, "plain" | "shape" | "digest"> {
  statement?: Statement;
  part: string | undefined;
}

function movedIn(library: string, keys: readonly string[], reads: Readonly<Record<string, readonly Reading[]>> | undefined, runs: readonly string[] | undefined, beside: { started: ReadonlySet<string>; isMount: boolean }, isAsLoaded: (one: Shipped) => boolean): ShippedMove[] {
  const times = new Map(keys.flatMap((key) => {
    const time = shipped.get(library)?.get(key)?.time;
    return time === undefined ? [] : [[key, time] as const];
  }));
  return keys.flatMap((key) => {
    const one = shipped.get(library)?.get(key);
    if (one === undefined) return [];
    const { own, first, statements } = one;
    const isLater = !isAsLoaded(one);
    if (statements.length === 0 && !isLater) return [];
    if (own.isCache && isGrown(own, isHeld(own.value) ? first.get(own.value) : undefined)) return [];
    const readings = reads?.[key] ?? whole;
    const plain = plainIn(first);
    const at = key.lastIndexOf("#");
    const moved = { file: key.slice(0, at), name: key.slice(at + 1), start: own.start, end: own.end, part: partLeft(key.slice(at + 1), readings, sameIn(first, own), plain) };
    const isInOrder = !beside.isMount || readings.every(({ at }) => at === undefined);
    const isRunBeside = (file: string): boolean => isInOrder && beside.started.has(file);
    const unseen = statements.filter(({ file, declares, isWhole, isMeant, ...change }) => {
      if (isMeant || (isWhole ? runs?.includes(file) === true || isRunBeside(file) : declares.some((name) => keys.includes(keyOf({ file, name }))))) return false;
      const isBefore = (reading: Reading): boolean => isWhole && !change.isUnsure && !(beside.isMount && beside.started.has(file)) && reading.before?.includes(file) === true && isFinished(reading, plain, shapeIn(first));
      return isRead(readings.filter((reading) => !isBefore(reading)), change, times, plain);
    });
    return [...unseen.map((statement) => ({ ...moved, isLate: false, statement })), ...(own.isCache || !isLater || !isRead(readings, { same: sameIn(one.last, own), after: Number.POSITIVE_INFINITY }, times, plain) ? [] : [{ ...moved, isLate: true }])];
  });
}

function changedIn({ package: name, kept, components: known }: LibraryManifest, { components, diagnostics }: Pick<Usage, "components" | "diagnostics">, isMount: boolean): { found: Diagnostic[]; changed: Diagnostic[] } {
  if (kept === undefined) return { found: [...diagnostics], changed: [] };
  const compared = new Map<Shipped, boolean>();
  const isAsLoaded = (one: Shipped): boolean => {
    const isSame = compared.get(one) ?? isAlike(one.last, one.own);
    compared.set(one, isSame);
    return isSame;
  };
  const started = new Set(components.flatMap(({ id, load }) => (load === "eager" && Object.hasOwn(known, id) ? (known[id]?.runs ?? []) : [])));
  const found = [...new Set(components.flatMap(({ id, inner = [] }) => [id, ...inner]))].flatMap((id) => (Object.hasOwn(kept.names, id) ? movedIn(name, kept.names[id] ?? [], kept.reads[id], kept.runs[id], { started, isMount }, isAsLoaded) : []));
  const said = found.map(({ name, statement, part, ...own }): Diagnostic => {
    const { file, start, end } = statement === undefined || statement.isUnsure ? own : statement;
    const value = { name, inProgram: true, part };
    if (statement === undefined) return { file, start, end, code: ss2023.code, severity: "warning", message: ss2023.message(value), fix: ss2023.fix(value) };
    const isDeclaration = statement.declares.length > 0;
    const known = statement.isUnsure ? value : { ...value, by: { text: "", line: placeOf({ lines: kept.lines[file] ?? "" }, start).line, isDeclaration } };
    return { file, start, end, code: ss2022.code, severity: isDeclaration ? "warning" : ss2022.severity, message: ss2022.message(known), fix: ss2022.fix(known) };
  });
  const later = new Set(found.flatMap((one) => {
    const { own, statements } = shipped.get(name)?.get(keyOf(one)) ?? {};
    return own === undefined || statements?.length !== 0 ? [] : [own.value, current(own)];
  }));
  return {
    found: diagnostics.filter((one) => readFrom.get(one)?.some((base) => later.has(base)) !== true),
    changed: [...new Map(said.map((one) => [`${one.file}:${one.start}:${one.message}`, one])).values()],
  };
}
