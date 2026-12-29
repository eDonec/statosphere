import { existsSync, statSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import type { PathAliases, Session } from "./ts/session.ts";

export interface Aliases {
  // Where `paths` of the config nearest to the importer lead an import, in the order they are tried, or nothing where no pattern fits.
  targets(specifier: string, importer: string): readonly string[] | undefined;
  // The import as a relative one, for a file of the site that its first target names.
  asRelative(specifier: string, importer: string): string | undefined;
  // The file with that very name.
  file(specifier: string, importer: string): string | undefined;
  // The config nearest to a file, or none for one in node_modules.
  configOf(importer: string): string | undefined;
  // Where `paths` lead an import whose config has a `baseUrl` too: esbuild would start from that one, and TypeScript does not.
  besideBaseUrl(specifier: string, importer: string): readonly string[] | undefined;
  // Reads the configs again, which a rebuild may find changed with no event.
  forget(): void;
}

const bare = /^(?![./\\]|[a-z][a-z\d+.-]*:)/i;

export function targetsOf({ paths, from, baseUrl }: PathAliases, specifier: string): readonly string[] | undefined {
  const fits = Object.keys(paths).flatMap((pattern) => {
    const star = pattern.indexOf("*");
    if (star === -1) return pattern === specifier ? [{ pattern, length: Number.POSITIVE_INFINITY, inside: "" }] : [];
    const end = pattern.slice(star + 1);
    return specifier.length >= pattern.length - 1 && specifier.startsWith(pattern.slice(0, star)) && specifier.endsWith(end) ? [{ pattern, length: star, inside: specifier.slice(star, specifier.length - end.length) }] : [];
  });
  const best = fits.reduce<(typeof fits)[number] | undefined>((found, fit) => (found === undefined || fit.length > found.length || (fit.length === found.length && fit.pattern.length > found.pattern.length) ? fit : found), undefined);
  const targets = best === undefined ? [] : (paths[best.pattern] ?? []).map((target) => resolve(from, target.replace("*", () => best.inside)));
  if (baseUrl !== undefined) targets.push(resolve(baseUrl, specifier));
  return targets.length === 0 ? undefined : targets;
}

const nearestIn = (folder: string): string | undefined => ["tsconfig.json", "jsconfig.json"].map((name) => join(folder, name)).find((path) => existsSync(path));

export function configAbove(folder: string): string | undefined {
  const up = dirname(folder);
  return nearestIn(folder) ?? (up === folder ? undefined : configAbove(up));
}

export function createAliases(root: string, session: Session): Aliases {
  const configs = new Map<string, string | undefined>();
  const read = new Map<string, PathAliases>();
  const nearest = (folder: string): string | undefined => {
    if (configs.has(folder)) return configs.get(folder);
    const up = dirname(folder);
    const found = nearestIn(folder) ?? (up === folder ? undefined : nearest(up));
    configs.set(folder, found);
    return found;
  };
  // esbuild reads no config in node_modules.
  const isInstalled = (importer: string): boolean => importer.split(/[\\/]/).includes("node_modules");
  const configOf = (importer: string): string | undefined => (isInstalled(importer) ? undefined : nearest(dirname(importer)));
  const readOf = (config: string): PathAliases => {
    const found = read.get(config) ?? session.aliases(config);
    read.set(config, found);
    return found;
  };
  const targets = (specifier: string, importer: string): readonly string[] | undefined => {
    const config = bare.test(specifier) ? configOf(importer) : undefined;
    if (config === undefined) return undefined;
    return targetsOf(readOf(config), specifier);
  };
  const isFile = (path: string): boolean => statSync(path, { throwIfNoEntry: false })?.isFile() === true;
  return {
    targets,
    configOf,
    besideBaseUrl(specifier, importer) {
      const config = bare.test(specifier) ? configOf(importer) : undefined;
      const { baseUrl, ...paths } = config === undefined ? { baseUrl: undefined } : readOf(config);
      return baseUrl === undefined || !("paths" in paths) ? undefined : targetsOf(paths, specifier);
    },
    forget() {
      configs.clear();
      read.clear();
    },
    asRelative(specifier, importer) {
      const [first] = configOf(importer) === resolve(root, "tsconfig.json") ? (targets(specifier, importer) ?? []) : [];
      if (first === undefined) return undefined;
      const path = relative(dirname(importer), first).split(sep).join("/");
      return path.startsWith("../") ? path : `./${path}`;
    },
    file: (specifier, importer) => targets(specifier, importer)?.find(isFile),
  };
}

const shared = new WeakMap<Session, Aliases>();

// The server and the client build of one site look for the same configs. The server build, which comes first, forgets them at its start.
export function aliasesOf(root: string, session: Session): Aliases {
  const found = shared.get(session) ?? createAliases(root, session);
  shared.set(session, found);
  return found;
}
