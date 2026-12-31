import { resolve } from "node:path";
import type { Diagnostic } from "../compiler/diagnostics/index.ts";
import ss2022 from "../compiler/diagnostics/ss2022.ts";
import ss2023 from "../compiler/diagnostics/ss2023.ts";
import ss2024 from "../compiler/diagnostics/ss2024.ts";
import ss2027 from "../compiler/diagnostics/ss2027.ts";
import { removableEnd, removableStart } from "../compiler/emit-server/index.ts";
import { isFunctionDeclaration, topLevelNames } from "../compiler/ts/nodes.ts";
import type { Session } from "../compiler/ts/session.ts";
import { keyOf, type Moved, type Statement, type Traced } from "../render/changed.ts";
import { isFinished, isRead, partLeft, type Reading } from "../render/readings.ts";
import { byCodeUnit } from "../router/routes.ts";
import type { ClientBuild } from "./client-graph.ts";
import { isBare, mayChange } from "./load-changes.ts";
import { readScript, type Script } from "./script-reads.ts";
import type { ServerBuild } from "./server-graph.ts";
import { type Loads, bringsChange, turnedIn } from "./start-order.ts";
import { type UnrunChange, unrunOn, type UnrunPart, type UnrunReading } from "./unrun.ts";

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
export const readBy = (root: string, session: Session): Pick<MovedInput, "read" | "source"> & Pick<UnrunInput, "statementOf" | "isActive"> => {
  let files: ReadonlySet<string> | undefined;
  const isOwn = (file: string): boolean => {
    files ??= new Set(session.files().map((one) => resolve(one)));
    return files.has(resolve(root, file)) || session.provides(resolve(root, file));
  };
  return {
    read(text) {
      const file = resolve(root, "node_modules/.cache/stato-script.js");
      const known = new Map<string, readonly string[]>();
      const declared = (one: string): readonly string[] => {
        const names = known.get(one) ?? (!isOwn(one) ? [] : session.tree(resolve(root, one)).statements.flatMap((statement) => (isFunctionDeclaration(statement) && statement.name !== undefined ? [statement.name.text] : topLevelNames(statement))));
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
    isActive: (file) => isOwn(file) && mayChange(session.tree(resolve(root, file))),
    statementOf(file, at) {
      const tree = session.tree(resolve(root, file));
      const bare = [...tree.statements].filter(isBare);
      const statement = bare[at] ?? bare[0];
      const [start, end] = [statement?.getStart() ?? 0, statement?.end ?? 0];
      return { file, start, end, text: tree.text.slice(start, end), line: tree.text.slice(0, start).split("\n").length };
    },
  };
};

type Place = Pick<Diagnostic, "file" | "start" | "end">;
const placed = ({ file, start, end }: Place): Place => ({ file, start, end });
const atLoad = (one: Place, isDeclaration: boolean, ...args: Parameters<typeof ss2022.message>): Diagnostic => ({ ...placed(one), code: ss2022.code, severity: isDeclaration ? "warning" : ss2022.severity, message: ss2022.message(...args), fix: ss2022.fix(...args) });
const byRender = (one: Moved, part: string | undefined): Diagnostic => ({ ...placed(one), code: ss2023.code, severity: ss2023.severity, message: ss2023.message({ name: one.name, part }), fix: ss2023.fix({ name: one.name, part }) });
const byTimer = (one: Moved, part: string | undefined): Diagnostic => ({ ...placed(one), code: ss2024.code, severity: ss2024.severity, message: ss2024.message(one.name, part), fix: ss2024.fix(one.name, part) });

type Beside = { reader: string; holder: string } | undefined;

const atStatement = (name: string, statement: Statement, source: string, part: string | undefined, beside: Beside): Diagnostic => {
  const whole = source.slice(statement.start, statement.end);
  const first = (whole.split("\n")[0] ?? "").trim();
  const text = whole.includes("\n") || first.endsWith("}") ? first : `${first};`;
  const line = source.slice(0, statement.start).split("\n").length;
  const isDeclaration = statement.declares.length > 0;
  return atLoad(statement, isDeclaration, { name, part, by: { text, line, isDeclaration, beside } });
};

export interface MovedPage {
  files: readonly string[];
  components: readonly { id: string; name: string; load: string }[];
  loads: Loads;
}

export interface MovedInput {
  moved: readonly Moved[];
  client: Pick<ClientBuild, "sources" | "holds">;
  read(script: string): Script;
  source(file: string): string;
  trace(keys: readonly string[], declarations: readonly string[]): Promise<Traced>;
  pages: readonly MovedPage[];
  modules: ServerBuild["modules"];
  ranOn: ServerBuild["placesOf"];
}

const always = new Map<string, number>();

export function placesOf(starts: readonly string[], modules: ServerBuild["modules"]): ReadonlyMap<string, number> {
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

export async function changesUnseen({ moved, client, read, source, trace, pages, modules, ranOn }: MovedInput): Promise<Diagnostic[]> {
  if (moved.length === 0) return [];
  const startedOn = ({ components }: MovedPage): ReadonlySet<string> => new Set(components.filter(({ load }) => load === "eager").flatMap(({ id }) => [...(client.holds.get(id) ?? [])]));
  const started = new Map(pages.map((page) => [page, startedOn(page)]));
  const scripts = [...new Map(pages.flatMap(({ components }) => components.map(({ id, name }) => [id, name] as const)))].flatMap(([id, name]) => {
    const text = client.sources.get(id);
    const beside = pages.filter(({ components }) => components.some((one) => one.id === id)).map((page) => started.get(page));
    const holds = (file: string): boolean => client.holds.get(id)?.has(file) === true || beside.every((files) => files?.has(file) === true);
    return text === undefined ? [] : [{ name, script: read(text), holds, isIn: (file: string): boolean => client.holds.get(id)?.has(file) === true }];
  });
  const allScripts = scripts;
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
    const besideOf = (statement: Statement): Beside => {
      const reader = scripts.find((script) => isReadIn(script.readings, statement, one) && !runs(statement, script));
      const holder = allScripts.find(({ script, isIn }) => (statement.isWhole ? isIn(statement.file) : statement.declares.some((name) => script.declares(keyOf({ file: statement.file, name })))));
      return reader === undefined || holder === undefined ? undefined : { reader: reader.name, holder: holder.name };
    };
    const part = partLeft(one.name, scripts.flatMap(({ readings }) => readings), one.same, one.plain);
    const isSame = ends.get(keyOf(one)) === one.digest;
    const isExplained = one.isLate ? later.length > 0 && isSame : all.length > 0;
    const byPage: Statement = { file: "", start: 0, end: 0, declares: [], isWhole: false, isMeant: false, isUnsure: false, isLater: one.isLate, same: one.isLate ? one.sameSince : one.same, after: one.isLate ? Number.POSITIVE_INFINITY : 0 };
    const isLeft = !isExplained && scripts.some(({ readings }) => isReadIn(readings, byPage, one));
    const isLater = later.some((change) => scripts.some((script) => isReadIn(script.readings, change, one) && !(isSame && runs(change, script))));
    const said = [...unseen.map((statement) => (statement.isUnsure ? atLoad(one, statement.declares.length > 0, { name: one.name, part }) : atStatement(one.name, statement, source(statement.file), part, besideOf(statement)))), ...(isLater ? [byTimer(one, part)] : isLeft ? [byRender(one, part)] : [])];
    return said.map((diagnostic) => ({ of: one, ...diagnostic }));
  });
  const loads = [...new Map(pages.map((page, at) => [JSON.stringify([page.files, page.loads]), { ...page, places: places[at] as ReadonlyMap<string, number> }])).values()];
  const turned = readers.flatMap(({ one, scripts }) => {
    const readings = [...new Map(scripts.flatMap(({ readings }) => readings.flatMap(({ at, isHanded: _isHanded, ...reading }) => (at === undefined ? [] : [[`${at} ${reading.path.join("\0")}`, { at, reading }] as const])))).values()];
    if (found.some(({ of, severity }) => of === one && severity === "error")) return [];
    return (traced.get(keyOf(one)) ?? []).filter(({ isWhole, isMeant, isUnsure, isLater }) => isWhole && !isMeant && !isUnsure && isLater !== true).flatMap((change) => readings.flatMap(({ at, reading }) => {
      const [file, name] = [at.slice(0, at.lastIndexOf("#")), at.slice(at.lastIndexOf("#") + 1)];
      if (file === change.file || !isRead([reading], change, always, one.plain)) return [];
      return loads.flatMap(({ files, loads, places }) => {
        const then = times.get(at);
        const [read, changedAt] = [places.get(file), places.get(change.file)];
        const isChangedFirst = then === undefined ? (read === undefined || changedAt === undefined ? undefined : changedAt < read || bringsChange(loads, change.file, file)) : change.after <= then;
        const beside = isChangedFirst === undefined ? undefined : turnedIn(loads, change.file, file, isChangedFirst);
        if (beside === undefined || isChangedFirst === undefined) return [];
        const own = ranOn(files);
        const [ownRead, ownChanged] = [own.get(file), own.get(change.file)];
        const isLeftOut = then !== undefined && beside.isSure && read !== undefined && changedAt !== undefined && changedAt < read !== isChangedFirst && ownRead !== undefined && ownChanged !== undefined && ownChanged < ownRead === isChangedFirst;
        const said = { name: one.name, reader: { name, file, component: beside.reader }, change: { file: change.file, line: source(change.file).slice(0, change.start).split("\n").length, component: beside.change }, isBefore: !isChangedFirst, isSure: beside.isSure, by: then === undefined ? "imports" as const : "build" as const, isLeftOut };
        return [{ ...placed(change), code: ss2027.code, severity: ss2027.severity, message: ss2027.message(said), fix: ss2027.fix(said) }];
      });
    }));
  });
  const all: Diagnostic[] = found.map(({ of: _of, ...diagnostic }) => diagnostic);
  const isError = all.filter(({ severity }) => severity === "error");
  return [...new Map([...all.filter(({ severity }) => severity !== "error"), ...turned, ...isError].map((one) => [`${one.file}:${one.start}:${one.severity === "error" ? "" : one.message}`, one])).values()];
}

export interface UnrunInput {
  client: Pick<ClientBuild, "sources">;
  read: MovedInput["read"];
  statementOf(file: string, at: number): Place & { text: string; line: number };
  isActive(file: string): boolean;
  pages: readonly MovedPage[];
  modules: ServerBuild["modules"];
  ranOn: ServerBuild["placesOf"];
}

export function hasUnrun({ files, loads }: MovedPage, { ranOn, isActive }: Pick<UnrunInput, "ranOn" | "isActive">): boolean {
  const ran = ranOn(files);
  return [...new Set([...loads.first, ...loads.later].flatMap(({ runs }) => runs))].some((file) => !ran.has(file) && isActive(file));
}

export function unrunParts({ client, read, statementOf, modules }: Omit<UnrunInput, "pages" | "ranOn" | "isActive">): (components: readonly { id: string; name: string }[], places: ReadonlyMap<string, number>, ran: Pick<ReadonlySet<string>, "has">) => UnrunPart[] {
  const scripts = new Map<string, Script | undefined>();
  const scriptOf = (id: string): Script | undefined => {
    const text = client.sources.get(id);
    if (!scripts.has(id)) scripts.set(id, text === undefined ? undefined : read(text));
    return scripts.get(id);
  };
  const imports = (file: string, value: string): boolean => modules.get(file)?.imports.some((one) => one.kind === "module" && one.file === value) === true;
  const cut = (key: string): { file: string; name: string } => ({ file: key.slice(0, key.lastIndexOf("#")), name: key.slice(key.lastIndexOf("#") + 1) });
  return (components, places, ran) => {
    const held = components.map(({ id, name }) => ({ name, script: scriptOf(id) }));
    const found = held.map(({ script }) => (script?.changes() ?? []).filter(({ file }) => !ran.has(file) && places.has(file)).map(({ file, at, key, path }): UnrunChange => {
      const { text, ...statement } = statementOf(file, at);
      return { ...statement, key, path, text: (text.split("\n")[0] ?? "").trim(), place: places.get(file) ?? 0 };
    }));
    const keys = new Set(found.flat().map(({ key }) => key));
    return held.map(({ name, script }, index) => ({
      name,
      changes: found[index] ?? [],
      reads: [...keys].flatMap((key) => (script?.reads(key) ?? []).flatMap(({ file, path, at, writes }): UnrunReading[] => {
        if (writes !== undefined) return [];
        const value = cut(key).file;
        if (at === undefined) return ran.has(value) && imports(file, value) ? [{ key, path, file, isShown: true }] : [];
        const copy = cut(at);
        const place = places.get(copy.file);
        return place === undefined ? [] : [{ key, path, file, isShown: ran.has(copy.file), copy: { ...copy, place } }];
      })),
    }));
  };
}

export function changesUnrun({ pages, ranOn, ...input }: UnrunInput): Diagnostic[] {
  const partsOn = unrunParts(input);
  const found = pages.flatMap(({ files, components, loads }) => unrunOn(partsOn(components, placesOf(files, input.modules), ranOn(files)), loads));
  return [...new Map(found.map((one) => [`${one.file}:${one.start}:${one.code}`, one])).values()];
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
