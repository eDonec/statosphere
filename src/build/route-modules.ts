import type { Diagnostic } from "../compiler/diagnostics/index.ts";
import { routeFiles } from "../compiler/plugin.ts";
import type { Statement, Traced } from "../render/changed.ts";
import { isRead } from "../render/readings.ts";
import type { Route } from "../router/routes.ts";
import type { ClientBuild } from "./client-graph.ts";
import type { MovedInput } from "./moved-values.ts";
import type { Alone } from "./protocol.ts";
import type { ServerBuild } from "./server-graph.ts";

type Server = Pick<ServerBuild, "modules" | "placesOf" | "startsOf">;

interface Written {
  file: string;
  text: string;
}

export const fileOf = (key: string): string => key.slice(0, key.lastIndexOf("#"));

function importersOf(file: string, modules: ServerBuild["modules"], among: ReadonlyMap<string, number>): ReadonlySet<string> {
  const found = new Set([file]);
  for (const one of found) for (const other of among.keys()) if (modules.get(other)?.imports.some(({ kind, file }) => kind === "module" && file === one) === true) found.add(other);
  return found;
}

const isSameOrder = (some: readonly string[], one: ReadonlyMap<string, number>, other: ReadonlyMap<string, number>): boolean => {
  const sorted = (places: ReadonlyMap<string, number>): string[] => [...some].sort((a, b) => (places.get(a) ?? 0) - (places.get(b) ?? 0));
  const wanted = sorted(other);
  return sorted(one).every((file, at) => file === wanted[at]);
};

function isOther(file: string, statements: readonly Statement[], own: ReadonlyMap<string, number>, whole: ReadonlyMap<string, number>, modules: ServerBuild["modules"]): boolean {
  if (!own.has(file)) return false;
  if (statements.some((one) => one.isUnsure || !own.has(one.file))) return true;
  const some = new Set([...statements.map((one) => one.file), ...importersOf(file, modules, own)]);
  return !isSameOrder([...some], own, whole);
}

const writtenBy = (sources: ReadonlyMap<string, string>, components: readonly { id: string; file: string }[]): Written[] => {
  const files = new Map(components.map(({ id, file }) => [id, file]));
  return [...sources].map(([id, text]) => {
    const file = files.get(id);
    if (file === undefined) throw new Error(`No component has the id \`${id}\` of a client script.`);
    return { file, text };
  });
};

export const isTurned = (changes: Traced["changes"], modules: ServerBuild["modules"], before: ReadonlyMap<string, number>, now: ReadonlyMap<string, number>): boolean =>
  changes.some(([key, statements]) => {
    const some = new Set([...statements.map(({ file }) => file), ...importersOf(fileOf(key), modules, now)]);
    return !isSameOrder([...some].filter((file) => before.has(file) && now.has(file)), before, now);
  });

const all = { same: undefined, after: 0 };

export async function routesAlone(routes: readonly Route[], asked: readonly Route[], server: Server, changes: Traced["changes"], read: MovedInput["read"], client: () => Promise<Pick<ClientBuild, "sources" | "diagnostics">>, components: readonly { id: string; file: string }[]): Promise<{ alone: ReadonlyMap<Route, Alone>; diagnostics: readonly Diagnostic[] }> {
  const whole = server.placesOf(routeFiles(routes));
  const found = asked.filter(({ kind }) => kind === "page").flatMap((route) => {
    const own = server.placesOf(routeFiles([route]));
    if (own.size === whole.size && isSameOrder([...own.keys()], own, whole)) return [];
    const keys = changes.flatMap(([key, statements]) => (statements.length > 0 && isOther(fileOf(key), statements, own, whole, server.modules) ? [key] : []));
    return keys.length === 0 ? [] : [{ route, own, keys }];
  });
  if (found.length === 0) return { alone: new Map(), diagnostics: [] };
  const made = await client().catch(() => undefined);
  const scripts = made === undefined || made.diagnostics.some(({ severity }) => severity === "error") ? undefined : writtenBy(made.sources, components).map(({ file, text }) => ({ file, script: read(text) }));
  const alone = found.filter(({ own, keys }) => scripts === undefined || scripts.some(({ file, script }) => own.has(file) && keys.some((key) => isRead(script.readings(key), all, new Map(), [])))).map(({ route }) => route);
  if (alone.length === 0) return { alone: new Map(), diagnostics: [] };
  const { urls, diagnostics } = await server.startsOf(alone.flatMap((route) => routeFiles([route])));
  const urlOf = (file: string): string => urls.get(file) as string;
  return { alone: new Map(alone.map((route) => [route, { route: route.pattern, files: routeFiles([route]).map(urlOf), module: urlOf(route.file), layouts: route.layouts.map(urlOf) }])), diagnostics };
}
