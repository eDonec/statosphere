import { type LibraryManifest, placeOf } from "../build/library-manifest.ts";
import type { Usage } from "../build/protocol.ts";
import type { Diagnostic } from "../compiler/diagnostics/index.ts";
import ss2020 from "../compiler/diagnostics/ss2020.ts";
import { type Contents, contentsOf, current, isAlike, isGrown, isHeld, keyOf, type Moved, type Own, type Statement } from "./changed.ts";
import { comparison, readFrom } from "./comparison.ts";

interface Shipped {
  own: Own;
  first: Contents;
  last: Contents;
  statements: Statement[];
}

const shipped = new Map<string, Map<string, Shipped>>();

export function $noted(library: string, file: string, name: string, read: () => unknown, start: number, end: number, isCache: boolean): void {
  comparison.of = changedIn;
  const own = { read, value: current({ read }), start, end, isCache };
  const first = contentsOf(own);
  const names = shipped.get(library) ?? new Map<string, Shipped>();
  shipped.set(library, names.set(keyOf({ file, name }), { own, first, last: first, statements: [] }));
}

export function $passed(library: string, file: string, start: number, end: number, declares: readonly string[], isWhole: boolean, isMeant = false): void {
  for (const one of shipped.get(library)?.values() ?? []) {
    if (isAlike(one.last, one.own)) continue;
    one.statements.push({ file, start, end, declares, isWhole, isMeant });
    one.last = contentsOf(one.own);
  }
}

interface ShippedMove extends Moved {
  statement?: Statement;
}

function movedIn(library: string, keys: readonly string[], runs: readonly string[] | undefined, isAsLoaded: (one: Shipped) => boolean): ShippedMove[] {
  return keys.flatMap((key) => {
    const one = shipped.get(library)?.get(key);
    if (one === undefined) return [];
    const { own, first, statements } = one;
    const isLater = !isAsLoaded(one);
    if (statements.length === 0 && !isLater) return [];
    if (own.isCache && isGrown(own, isHeld(own.value) ? first.get(own.value) : undefined)) return [];
    const at = key.lastIndexOf("#");
    const moved = { file: key.slice(0, at), name: key.slice(at + 1), start: own.start, end: own.end };
    const unseen = statements.filter(({ file, declares, isWhole, isMeant }) => !isMeant && !(isWhole ? runs?.includes(file) === true : declares.some((name) => keys.includes(keyOf({ file, name })))));
    return [...unseen.map((statement) => ({ ...moved, isLate: false, statement })), ...(own.isCache || !isLater ? [] : [{ ...moved, isLate: true }])];
  });
}

function changedIn({ package: name, kept }: LibraryManifest, { components, diagnostics }: Pick<Usage, "components" | "diagnostics">): { found: Diagnostic[]; changed: Diagnostic[] } {
  if (kept === undefined) return { found: [...diagnostics], changed: [] };
  const compared = new Map<Shipped, boolean>();
  const isAsLoaded = (one: Shipped): boolean => {
    const isSame = compared.get(one) ?? isAlike(one.last, one.own);
    compared.set(one, isSame);
    return isSame;
  };
  const found = [...new Set(components.flatMap(({ id, inner = [] }) => [id, ...inner]))].flatMap((id) => (Object.hasOwn(kept.names, id) ? movedIn(name, kept.names[id] ?? [], kept.runs[id], isAsLoaded) : []));
  const said = found.map(({ name, statement, ...own }): Diagnostic => {
    const { file, start, end } = statement ?? own;
    const isDeclaration = statement !== undefined && statement.declares.length > 0;
    const loaded = statement === undefined ? { name, inProgram: true } : { name, text: "", line: placeOf({ lines: kept.lines[file] ?? "" }, start).line, isDeclaration, inProgram: true };
    const args = ["", "", undefined, undefined, undefined, undefined, undefined, loaded] as const;
    return { file, start, end, code: ss2020.code, severity: statement === undefined || isDeclaration ? "warning" : ss2020.severity, message: ss2020.message(...args), fix: ss2020.fix(...args) };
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
