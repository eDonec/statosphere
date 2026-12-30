import { resolve } from "node:path";
import type { Diagnostic } from "../compiler/diagnostics/index.ts";
import ss2020 from "../compiler/diagnostics/ss2020.ts";
import { removableEnd, removableStart } from "../compiler/emit-server/index.ts";
import { variantSuffix } from "../compiler/plugin.ts";
import { topLevelNames } from "../compiler/ts/nodes.ts";
import type { Session } from "../compiler/ts/session.ts";
import { keyOf, type Moved, type Statement } from "../render/changed.ts";
import { byCodeUnit } from "../router/routes.ts";
import type { ClientBuild } from "./client-graph.ts";
import type { Traced } from "./protocol.ts";
import type { ServerBuild } from "./server-graph.ts";

// A script as the bundler left it, and what declares the names at the top of each module in it.
interface Kept {
  source: string;
  heads: ReadonlyMap<string, readonly string[]>;
}

const declaration = /^(?:var|let|const|class|function\*?|async function\*?) (.*)$/;

// The bundler writes the path of a module above its code, and each statement at the top of it from the start of a line.
function keptIn(source: string): Kept {
  const found = new Map<string, string[]>();
  let heads: string[] | undefined;
  for (const line of source.split("\n")) {
    if (line.startsWith("// ")) {
      const file = line.slice(3).replace(variantSuffix, "");
      heads = found.get(file) ?? [];
      found.set(file, heads);
      continue;
    }
    const head = declaration.exec(line)?.[1];
    if (head !== undefined) heads?.push(head);
  }
  return { source, heads: found };
}

// A name that another module has too gets a number, which no name of its own module has. A pattern stays whole for one of its names, so there the script has to use the name too.
function isKept({ source, heads }: Kept, file: string, name: string, declared: (file: string) => readonly string[]): boolean {
  const word = name.replaceAll("$", "\\$");
  const own = new RegExp(`(?:^|^[{[](?:[^=]*[\\s,:{[])?|, )(${word}(\\d*))(?![\\w$])`);
  return (heads.get(file) ?? []).some((head) => {
    const [, found, number] = own.exec(head) ?? [];
    if (found === undefined || (number !== "" && declared(file).includes(found))) return false;
    return !/^[{[]/.test(head) || source.split("\n").some((line) => !line.endsWith(head) && new RegExp(`(?<![\\w$.])${found.replaceAll("$", "\\$")}(?![\\w$:])`).test(line));
  });
}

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
export const readBy = (root: string, session: Session): Pick<MovedInput, "declared" | "source"> => ({
  declared: (file) => session.tree(resolve(root, file)).statements.flatMap(topLevelNames),
  source: (file) => session.tree(resolve(root, file)).text,
});

const said = (one: { file: string; start: number; end: number }, severity: Diagnostic["severity"], ...args: Parameters<typeof ss2020.message>): Diagnostic => ({ file: one.file, start: one.start, end: one.end, code: ss2020.code, severity, message: ss2020.message(...args), fix: ss2020.fix(...args) });

const atStatement = (name: string, statement: Statement, source: string): Diagnostic => {
  const whole = source.slice(statement.start, statement.end);
  const first = (whole.split("\n")[0] ?? "").trim();
  const text = whole.includes("\n") || first.endsWith("}") ? first : `${first};`;
  const line = source.slice(0, statement.start).split("\n").length;
  const isDeclaration = statement.declares.length > 0;
  return said(statement, isDeclaration ? "warning" : ss2020.severity, "", "", undefined, undefined, undefined, undefined, undefined, { name, text, line, isDeclaration });
};
const late = (one: Moved): Diagnostic => said(one, ss2020.severity, "", "", undefined, undefined, undefined, undefined, undefined, { name: one.name });

export interface MovedInput {
  moved: readonly Moved[];
  // The components that some page starts.
  components: readonly string[];
  client: Pick<ClientBuild, "sources" | "holds">;
  declared(file: string): readonly string[];
  source(file: string): string;
  trace(keys: readonly string[]): Promise<Traced>;
}

// What a script of a page keeps and the build has changed, unless the browser runs the same statement.
export async function changesUnseen({ moved, components, client, declared, source, trace }: MovedInput): Promise<Diagnostic[]> {
  if (moved.length === 0) return [];
  const scripts = [...new Set(components)].flatMap((id) => {
    const source = client.sources.get(id);
    return source === undefined ? [] : [{ kept: keptIn(source), holds: client.holds.get(id) }];
  });
  const readers = moved.map((one) => ({ one, scripts: scripts.filter(({ kept }) => isKept(kept, one.file, one.name, declared)) })).filter(({ scripts }) => scripts.length > 0);
  if (readers.length === 0) return [];
  const traced = new Map(await trace(readers.map(({ one }) => keyOf(one))));
  const found = readers.flatMap(({ one, scripts }) => {
    const statements = traced.get(keyOf(one)) ?? [];
    const runs = ({ file, isWhole, isMeant, declares }: Statement, { kept, holds }: (typeof scripts)[number]): boolean => isMeant || (isWhole ? holds?.has(file) === true : declares.some((name) => isKept(kept, file, name, declared)));
    const unseen = statements.filter((statement) => scripts.some((script) => !runs(statement, script)));
    const isExplained = statements.length > 0 && !one.isLate;
    return [...unseen.map((statement) => atStatement(one.name, statement, source(statement.file))), ...(isExplained ? [] : [late(one)])];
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
  runs: ReadonlyMap<string, readonly string[]>;
  files: readonly string[];
}

export async function valuesKept(server: Pick<ServerBuild, "components" | "modules" | "codes">, buildNamed: () => Promise<Pick<ClientBuild, "sources" | "holds">>, declared: (file: string) => readonly string[]): Promise<KeptValues | undefined> {
  const own = reachable(server).flatMap((file) => partsOf(server.codes.get(file) ?? "").flatMap(({ what, name }) => (what === "own" ? [{ file, name }] : [])));
  if (own.length === 0) return undefined;
  const { sources, holds } = await buildNamed();
  const names = new Map<string, readonly string[]>();
  for (const [id, source] of sources) {
    const script = keptIn(source);
    const found = own.filter(({ file, name }) => isKept(script, file, name, declared)).map(keyOf);
    if (found.length > 0) names.set(id, found);
  }
  if (names.size === 0) return undefined;
  const ran = [...server.codes].flatMap(([file, code]) => partsOf(code).flatMap(({ what, name }) => (what === "ran" ? [{ file, isWhole: name === "whole" }] : [])));
  const whole = new Set(ran.flatMap(({ file, isWhole }) => (isWhole ? [file] : [])));
  const runs = new Map([...names.keys()].map((id) => [id, [...(holds.get(id) ?? [])].filter((file) => whole.has(file)).sort(byCodeUnit)] as const).filter(([, files]) => files.length > 0));
  return { names, runs, files: [...new Set([...own, ...ran].map(({ file }) => file))].sort(byCodeUnit) };
}
