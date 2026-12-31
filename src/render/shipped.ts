import { type LibraryManifest, placeOf } from "../build/library-manifest.ts";
import type { Usage } from "../build/protocol.ts";
import { bringsChange, type Loads, loadsFor, turnedIn } from "../build/start-order.ts";
import type { Diagnostic } from "../compiler/diagnostics/index.ts";
import ss2022 from "../compiler/diagnostics/ss2022.ts";
import ss2023 from "../compiler/diagnostics/ss2023.ts";
import ss2027 from "../compiler/diagnostics/ss2027.ts";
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
  turned?: { reader: { name: string; file: string; component: string }; component: string; isBefore: boolean; isSure: boolean; by: "program" | "imports" };
  part: string | undefined;
}

function movedIn(library: string, keys: readonly string[], reads: Readonly<Record<string, readonly Reading[]>> | undefined, runs: readonly string[] | undefined, beside: { started: ReadonlySet<string>; loads: Loads }, isAsLoaded: (one: Shipped) => boolean): ShippedMove[] {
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
    const unseen = statements.filter(({ file, declares, isWhole, isMeant, ...change }) => {
      if (isMeant || (isWhole ? runs?.includes(file) === true || beside.started.has(file) : declares.some((name) => keys.includes(keyOf({ file, name }))))) return false;
      const isBefore = (reading: Reading): boolean => isWhole && !change.isUnsure && reading.before?.includes(file) === true && isFinished(reading, plain, shapeIn(first));
      return isRead(readings.filter((reading) => !isBefore(reading)), change, times, plain);
    });
    const turned = statements.filter((statement) => statement.isWhole && !statement.isMeant && !statement.isUnsure && !unseen.includes(statement)).flatMap((statement) => readings.flatMap((reading) => {
      const { at, isHanded: _isHanded, ...plainly } = reading;
      if (at === undefined || !isRead([plainly], statement, new Map(), plain)) return [];
      const cut = at.lastIndexOf("#");
      const [reader, then] = [at.slice(0, cut), times.get(at)];
      const isChangedFirst = then === undefined ? reading.before?.includes(statement.file) !== true || bringsChange(beside.loads, statement.file, reader) : statement.after <= then;
      const found = reader === statement.file ? undefined : turnedIn(beside.loads, statement.file, reader, isChangedFirst);
      return found === undefined ? [] : [{ ...moved, isLate: false, statement, turned: { reader: { name: at.slice(cut + 1), file: reader, component: found.reader }, component: found.change, isBefore: !isChangedFirst, isSure: found.isSure, by: then === undefined ? "imports" as const : "program" as const } }];
    }));
    return [...unseen.map((statement) => ({ ...moved, isLate: false, statement })), ...turned.slice(0, 1), ...(own.isCache || !isLater || !isRead(readings, { same: sameIn(one.last, own), after: Number.POSITIVE_INFINITY }, times, plain) ? [] : [{ ...moved, isLate: true }])];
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
  const loads = loadsFor({ components: known }, components, isMount);
  const found = [...new Set(components.flatMap(({ id, inner = [] }) => [id, ...inner]))].flatMap((id) => (Object.hasOwn(kept.names, id) ? movedIn(name, kept.names[id] ?? [], kept.reads[id], kept.runs[id], { started, loads }, isAsLoaded).map((one) => ({ ...one, id })) : []));
  const besideOf = (id: string, { file, isWhole, declares }: Statement): { reader: string; holder: string } | undefined => {
    const runs = (other: string): boolean => (isWhole ? known[other]?.runs?.includes(file) === true || kept.runs[other]?.includes(file) === true : declares.some((name) => kept.names[other]?.includes(keyOf({ file, name })) === true));
    const [reader, holder] = [known[id]?.name, Object.entries(known).find(([other]) => runs(other))?.[1].name];
    return reader === undefined || holder === undefined ? undefined : { reader, holder };
  };
  const said = found.map(({ name, statement, part, turned, id, ...own }): Diagnostic => {
    const { file, start, end } = statement === undefined || statement.isUnsure ? own : statement;
    const value = { name, inProgram: true, part };
    if (statement === undefined) return { file, start, end, code: ss2023.code, severity: "warning", message: ss2023.message(value), fix: ss2023.fix(value) };
    if (turned !== undefined) {
      const { component, ...said } = turned;
      const copied = { ...said, name, change: { file, line: placeOf({ lines: kept.lines[file] ?? "" }, start).line, component } };
      return { file, start, end, code: ss2027.code, severity: ss2027.severity, message: ss2027.message(copied), fix: ss2027.fix(copied) };
    }
    const isDeclaration = statement.declares.length > 0;
    const known = statement.isUnsure ? value : { ...value, by: { text: "", line: placeOf({ lines: kept.lines[file] ?? "" }, start).line, isDeclaration, beside: besideOf(id, statement) } };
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
