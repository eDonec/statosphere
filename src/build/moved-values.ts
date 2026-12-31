import { resolve } from "node:path";
import type { Diagnostic } from "../compiler/diagnostics/index.ts";
import ss2022 from "../compiler/diagnostics/ss2022.ts";
import ss2023 from "../compiler/diagnostics/ss2023.ts";
import ss2024 from "../compiler/diagnostics/ss2024.ts";
import { removableEnd, removableStart } from "../compiler/emit-server/index.ts";
import { isFunctionDeclaration, topLevelNames } from "../compiler/ts/nodes.ts";
import type { Session } from "../compiler/ts/session.ts";
import { keyOf, type Moved, type Statement, type Traced } from "../render/changed.ts";
import { isFinished, isRead, partLeft, type Reading } from "../render/readings.ts";
import { byCodeUnit } from "../router/routes.ts";
import type { ClientBuild } from "./client-graph.ts";
import { readScript, type Script } from "./script-reads.ts";
import type { ServerBuild } from "./server-graph.ts";

// The modules whose values some script may hold: what the client code of a component asks for, with all that those import.
export function reachable({ components, modules }: Pick<ServerBuild, "components" | "modules">): string[] {
  const starts = new Set(components.map(({ file }) => file));
  const found = new Set<string>();
  const open = [...starts].flatMap((file) => modules.get(file)?.reads ?? []);
  while (open.length > 0) {
    const file = open.pop() as string;
    if (found.has(file)) continue;
    found.add(file);
    const record = modules.get(file);
    open.push(...(record?.reads ?? []), ...(record?.imports ?? []).flatMap((one) => (one.kind === "module" ? [one.file] : [])));
  }
  return [...new Set([...starts, ...found])].sort(byCodeUnit);
}

// What the text of the modules says, as the session has read it.
export const readBy = (root: string, session: Session): Pick<MovedInput, "read" | "source"> => ({
  read(text) {
    const file = resolve(root, "node_modules/.cache/stato-script.js");
    const inside = new Set(session.files().map((one) => resolve(one)));
    const known = new Map<string, readonly string[]>();
    const declared = (one: string): readonly string[] => {
      const names = known.get(one) ?? (!inside.has(resolve(root, one)) && !session.provides(resolve(root, one)) ? [] : session.tree(resolve(root, one)).statements.flatMap((statement) => (isFunctionDeclaration(statement) && statement.name !== undefined ? [statement.name.text] : topLevelNames(statement))));
      known.set(one, names);
      return names;
    };
    session.provide(file, { text, loader: "js" });
    try {
      return readScript(session.tree(file), declared);
    } finally {
      session.provide(file, undefined);
    }
  },
  source: (file) => session.tree(resolve(root, file)).text,
});

type Place = Pick<Diagnostic, "file" | "start" | "end">;
const placed = ({ file, start, end }: Place): Place => ({ file, start, end });
const atLoad = (one: Place, isDeclaration: boolean, ...args: Parameters<typeof ss2022.message>): Diagnostic => ({ ...placed(one), code: ss2022.code, severity: isDeclaration ? "warning" : ss2022.severity, message: ss2022.message(...args), fix: ss2022.fix(...args) });
const byRender = (one: Moved, part: string | undefined): Diagnostic => ({ ...placed(one), code: ss2023.code, severity: ss2023.severity, message: ss2023.message({ name: one.name, part }), fix: ss2023.fix({ name: one.name, part }) });
const byTimer = (one: Moved, part: string | undefined): Diagnostic => ({ ...placed(one), code: ss2024.code, severity: ss2024.severity, message: ss2024.message(one.name, part), fix: ss2024.fix(one.name, part) });

const atStatement = (name: string, statement: Statement, source: string, part: string | undefined): Diagnostic => {
  const whole = source.slice(statement.start, statement.end);
  const first = (whole.split("\n")[0] ?? "").trim();
  const text = whole.includes("\n") || first.endsWith("}") ? first : `${first};`;
  const line = source.slice(0, statement.start).split("\n").length;
  const isDeclaration = statement.declares.length > 0;
  return atLoad(statement, isDeclaration, { name, part, by: { text, line, isDeclaration } });
};

export interface MovedPage {
  files: readonly string[];
  components: readonly { id: string; load: string }[];
}

export interface MovedInput {
  moved: readonly Moved[];
  client: Pick<ClientBuild, "sources" | "holds">;
  read(script: string): Script;
  source(file: string): string;
  trace(keys: readonly string[], declarations: readonly string[]): Promise<Traced>;
  pages: readonly MovedPage[];
  modules: ServerBuild["modules"];
}

const always = new Map<string, number>();

function placesOf(starts: readonly string[], modules: ServerBuild["modules"]): ReadonlyMap<string, number> {
  const places = new Map<string, number>();
  const seen = new Set<string>();
  const run = (file: string): void => {
    if (seen.has(file)) return;
    seen.add(file);
    const { imports = [], reads = [] } = modules.get(file) ?? {};
    for (const one of imports) if (one.kind === "module") run(one.file);
    for (const one of reads) run(one);
    places.set(file, places.size);
  };
  for (const start of starts) run(start);
  return places;
}

export async function changesUnseen({ moved, client, read, source, trace, pages, modules }: MovedInput): Promise<Diagnostic[]> {
  if (moved.length === 0) return [];
  const startedOn = ({ components }: MovedPage): ReadonlySet<string> => new Set(components.filter(({ load }) => load === "eager").flatMap(({ id }) => [...(client.holds.get(id) ?? [])]));
  const started = new Map(pages.map((page) => [page, startedOn(page)]));
  const scripts = [...new Set(pages.flatMap(({ components }) => components.map(({ id }) => id)))].flatMap((id) => {
    const text = client.sources.get(id);
    const beside = pages.filter(({ components }) => components.some((one) => one.id === id)).map((page) => started.get(page));
    const holds = (file: string): boolean => client.holds.get(id)?.has(file) === true || beside.every((files) => files?.has(file) === true);
    return text === undefined ? [] : [{ script: read(text), holds }];
  });
  const readers = moved.map((one) => ({ one, scripts: scripts.flatMap((at) => {
    const readings = at.script.readings(keyOf(one));
    return isRead(readings, { same: one.same, after: 0 }, always, one.plain) ? [{ ...at, readings }] : [];
  }) })).filter(({ scripts }) => scripts.length > 0);
  if (readers.length === 0) return [];
  const declarations = readers.flatMap(({ scripts }) => scripts.flatMap(({ readings }) => readings.flatMap(({ at }) => at ?? [])));
  const { changes, times: seen, ran, digests } = await trace(readers.map(({ one }) => keyOf(one)), [...new Set(declarations)]);
  const [traced, times, ends, known, places] = [new Map(changes), new Map(seen), new Map(digests), new Set(ran), pages.map(({ files }) => placesOf(files, modules))];
  const isBefore = (at: string | undefined, { file, isWhole, isUnsure, isLater }: Statement): boolean => {
    const reader = at?.slice(0, at.lastIndexOf("#")) ?? "";
    if (at === undefined || known.has(reader)) return false;
    if (isLater === true) return true;
    const isKnown = [reader, file].every((one) => places.some((page) => page.has(one)));
    return isKnown && isWhole && !isUnsure && places.every((page) => (page.get(reader) ?? -1) <= (page.get(file) ?? Number.POSITIVE_INFINITY));
  };
  const isReadIn = (readings: readonly Reading[], change: Statement, { plain, shape }: Moved): boolean => isRead(readings.filter((reading) => !(isBefore(reading.at, change) && isFinished(reading, plain, shape))), change, times, plain);
  const found = readers.flatMap(({ one, scripts }) => {
    const all = traced.get(keyOf(one)) ?? [];
    const statements = all.filter(({ isLater }) => isLater !== true);
    const later = all.filter(({ isLater }) => isLater === true);
    const runs = ({ file, isWhole, isMeant, declares }: Statement, { script, holds }: (typeof scripts)[number]): boolean => isMeant || (isWhole ? holds(file) : declares.some((name) => script.declares(keyOf({ file, name }))));
    const unseen = statements.filter((statement) => scripts.some((script) => isReadIn(script.readings, statement, one) && !runs(statement, script)));
    const part = partLeft(one.name, scripts.flatMap(({ readings }) => readings), one.same, one.plain);
    const isSame = ends.get(keyOf(one)) === one.digest;
    const isExplained = one.isLate ? later.length > 0 && isSame : all.length > 0;
    const byPage: Statement = { file: "", start: 0, end: 0, declares: [], isWhole: false, isMeant: false, isUnsure: false, isLater: one.isLate, same: one.isLate ? one.sameSince : one.same, after: one.isLate ? Number.POSITIVE_INFINITY : 0 };
    const isLeft = !isExplained && scripts.some(({ readings }) => isReadIn(readings, byPage, one));
    const isLater = later.some((change) => scripts.some((script) => isReadIn(script.readings, change, one) && !(isSame && runs(change, script))));
    return [...unseen.map((statement) => (statement.isUnsure ? atLoad(one, statement.declares.length > 0, { name: one.name, part }) : atStatement(one.name, statement, source(statement.file), part))), ...(isLater ? [byTimer(one, part)] : isLeft ? [byRender(one, part)] : [])];
  });
  const isError = found.filter(({ severity }) => severity === "error");
  return [...new Map([...found.filter(({ severity }) => severity !== "error"), ...isError].map((one) => [`${one.file}:${one.start}:${one.severity === "error" ? "" : one.message}`, one])).values()];
}

const inText = (text: string): string => text.replace(/[/*]/g, "\\$&");
const removable = new RegExp(`${inText(removableStart)}(\\w+)(?: ([^*]+))?\\*/[^]*?${inText(removableEnd)}`, "g");
const partsOf = (code: string): { what: string; name: string }[] => [...code.matchAll(removable)].map(([, what = "", name = ""]) => ({ what, name }));

export const withoutUnkept = (file: string, code: string, kept: ReadonlySet<string>): string =>
  code.replace(removable, (whole: string, what: string, name: string) => ((what === "own" ? kept.has(keyOf({ file, name })) : kept.size > 0) ? whole : whole.replace(/[^\n]/g, " ")));

export interface KeptValues {
  names: ReadonlyMap<string, readonly string[]>;
  reads: ReadonlyMap<string, Readonly<Record<string, readonly Reading[]>>>;
  runs: ReadonlyMap<string, readonly string[]>;
  files: readonly string[];
}

export async function valuesKept(server: Pick<ServerBuild, "components" | "modules" | "codes">, entries: readonly string[], buildNamed: () => Promise<Pick<ClientBuild, "sources" | "holds">>, read: MovedInput["read"]): Promise<KeptValues | undefined> {
  const own = reachable(server).flatMap((file) => partsOf(server.codes.get(file) ?? "").flatMap(({ what, name }) => (what === "own" ? [{ file, name }] : [])));
  if (own.length === 0) return undefined;
  const { sources, holds } = await buildNamed();
  const ran = [...server.codes].flatMap(([file, code]) => partsOf(code).flatMap(({ what, name }) => (what === "ran" ? [{ file, isWhole: name === "whole" }] : [])));
  const whole = new Set(ran.flatMap(({ file, isWhole }) => (isWhole ? [file] : [])));
  const places = entries.map((entry) => placesOf([entry], server.modules));
  const known = new Map<string, readonly string[]>();
  const runAfter = (reader: string): readonly string[] => {
    const found = known.get(reader) ?? [...whole].filter((file) => {
      const all = places.filter((one) => one.has(file));
      return all.length > 0 && all.every((one) => (one.get(reader) ?? Number.POSITIVE_INFINITY) < (one.get(file) ?? 0));
    }).sort(byCodeUnit);
    known.set(reader, found);
    return found;
  };
  const readingIn = ({ copied, isDone, ...reading }: Reading): Reading => {
    const before = reading.at === undefined ? [] : runAfter(reading.at.slice(0, reading.at.lastIndexOf("#")));
    return before.length === 0 ? reading : { ...reading, ...(copied === undefined ? {} : { copied }), ...(isDone === undefined ? {} : { isDone }), before };
  };
  const names = new Map<string, readonly string[]>();
  const reads = new Map<string, Readonly<Record<string, readonly Reading[]>>>();
  for (const [id, source] of sources) {
    const script = read(source);
    const found = own.map(keyOf).filter((key) => script.declares(key));
    const partly = found.flatMap((key) => {
      const readings = [...new Map(script.readings(key).map(readingIn).map((one) => [JSON.stringify(one), one])).values()];
      return readings.some(({ path, at, writes }) => path.length === 0 && at === undefined && writes === undefined) ? [] : [[key, readings] as const];
    });
    if (partly.filter(([, readings]) => readings.length === 0).length === found.length) continue;
    names.set(id, found);
    if (partly.length > 0) reads.set(id, Object.fromEntries(partly));
  }
  if (names.size === 0) return undefined;
  const runs = new Map([...names.keys()].map((id) => [id, [...(holds.get(id) ?? [])].filter((file) => whole.has(file)).sort(byCodeUnit)] as const).filter(([, files]) => files.length > 0));
  return { names, reads, runs, files: [...new Set([...own, ...ran].map(({ file }) => file))].sort(byCodeUnit) };
}
