import type { Diagnostic } from "../compiler/diagnostics/index.ts";
import ss2027 from "../compiler/diagnostics/ss2027.ts";
import ss2028 from "../compiler/diagnostics/ss2028.ts";
import { bringsChange, type Loads, turnedIn } from "./start-order.ts";

export interface UnrunChange {
  key: string;
  path: readonly string[];
  file: string;
  start: number;
  end: number;
  line: number;
  text: string;
  place: number;
}

export interface UnrunReading {
  key: string;
  path: readonly string[];
  file: string;
  isShown: boolean;
  copy?: { name: string; file: string; place: number };
}

export interface UnrunPart {
  name: string;
  changes: readonly UnrunChange[];
  reads: readonly UnrunReading[];
}

const isAlong = (one: readonly string[], other: readonly string[]): boolean => one.slice(0, other.length).every((part, at) => part === other[at]);

export function unrunOn(parts: readonly UnrunPart[], loads: Loads): Diagnostic[] {
  const all = [...loads.first, ...loads.later];
  const changes = [...new Map(parts.flatMap(({ changes }) => changes).map((one) => [JSON.stringify(one), one])).values()];
  const found = changes.flatMap(({ key, path, file, start, end, line, text, place }) => parts.flatMap(({ name: shown, reads }) => reads.flatMap((reading): Diagnostic[] => {
    if (reading.key !== key || reading.file === file || !(isAlong(reading.path, path) || isAlong(path, reading.path))) return [];
    const bringing = all.filter(({ runs }) => runs.includes(file));
    const component = (bringing.find(({ name }) => name !== shown) ?? bringing[0])?.name;
    if (component === undefined) return [];
    const [at, name, { copy, isShown }] = [{ file, start, end }, key.slice(key.lastIndexOf("#") + 1), reading];
    const unrun = (): Diagnostic[] => {
      const said = { name, text, line, file, component, shown, copy: copy?.name };
      return isShown ? [{ ...at, code: ss2028.code, severity: ss2028.severity, message: ss2028.message(said), fix: ss2028.fix(said) }] : [];
    };
    if (copy === undefined) return unrun();
    if (copy.file === file) return [];
    const isBefore = copy.place < place && !bringsChange(loads, file, copy.file);
    const beside = turnedIn(loads, file, copy.file, !isBefore);
    if (beside === undefined) return isBefore ? [] : unrun();
    const said = { name, reader: { name: copy.name, file: copy.file, component: beside.reader }, change: { file, line, component: beside.change }, isBefore, isSure: beside.isSure, by: "imports" as const };
    return [{ ...at, code: ss2027.code, severity: "warning", message: ss2027.message(said), fix: ss2027.fix(said) }];
  })));
  return [...new Map(found.map((one) => [`${one.file}:${one.start}:${one.code}`, one])).values()];
}
