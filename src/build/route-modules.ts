import { routeFiles } from "../compiler/plugin.ts";
import type { Statement, Traced } from "../render/changed.ts";
import { isRead } from "../render/readings.ts";
import type { Route } from "../router/routes.ts";
import type { MovedInput } from "./moved-values.ts";
import type { Alone } from "./protocol.ts";
import type { ServerBuild } from "./server-graph.ts";

type Server = Pick<ServerBuild, "modules" | "placesOf" | "startsOf">;

export interface Written {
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

export const writtenBy = (sources: ReadonlyMap<string, string>, components: readonly { id: string; file: string }[]): Written[] => {
  const files = new Map(components.map(({ id, file }) => [id, file]));
  return [...sources].map(([id, text]) => {
    const file = files.get(id);
    if (file === undefined) throw new Error(`No component has the id \`${id}\` of a client script.`);
    return { file, text };
  });
};

const all = { same: undefined, after: 0 };

export async function routesAlone(routes: readonly Route[], asked: readonly Route[], server: Server, changes: Traced["changes"], read: MovedInput["read"], written: () => Promise<readonly Written[]>): Promise<ReadonlyMap<Route, Alone>> {
  const whole = server.placesOf(routeFiles(routes));
  const found = asked.filter(({ kind }) => kind === "page").flatMap((route) => {
    const own = server.placesOf(routeFiles([route]));
    const keys = changes.flatMap(([key, statements]) => (statements.length > 0 && isOther(fileOf(key), statements, own, whole, server.modules) ? [key] : []));
    return keys.length === 0 ? [] : [{ route, own, keys }];
  });
  if (found.length === 0) return new Map();
  const scripts = (await written()).map(({ file, text }) => ({ file, script: read(text) }));
  const alone = found.filter(({ own, keys }) => scripts.some(({ file, script }) => own.has(file) && keys.some((key) => isRead(script.readings(key), all, new Map(), [])))).map(({ route }) => route);
  const urls = await server.startsOf(alone.flatMap((route) => routeFiles([route])));
  const urlOf = (file: string): string => urls.get(file) as string;
  return new Map(alone.map((route) => [route, { route: route.pattern, files: routeFiles([route]).map(urlOf), module: urlOf(route.file), layouts: route.layouts.map(urlOf) }]));
}
