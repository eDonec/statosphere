import { existsSync } from "node:fs";
import { dirname, isAbsolute, join, relative, sep } from "node:path";
import { pathToFileURL } from "node:url";

const prefix = "stato-from:";

export const packageNameOf = (specifier: string): string => specifier.split("/").slice(0, specifier.startsWith("@") ? 2 : 1).join("/");

function isOnDisk(name: string, folder: string): boolean {
  const up = dirname(folder);
  return existsSync(join(folder, "node_modules", name)) || (up !== folder && isOnDisk(name, up));
}

// Whether an import that was not found from a file of a library is to be looked for from the site.
export function onlyTheSiteHas(specifier: string, importer: string, site: string, isInstalled = isOnDisk): boolean {
  if (/^(?:[#./\\]|[a-z][a-z\d+.-]*:)/i.test(specifier)) return false;
  const name = packageNameOf(specifier);
  return !isInstalled(name, dirname(importer)) && isInstalled(name, site);
}

// What a server module imports a package as, so that it is found from the file that asks for it. The path starts at the folder of the server modules.
export function importedFrom(specifier: string, importer: string, folder: string): string {
  const path = relative(folder, importer);
  const from = isAbsolute(path) ? pathToFileURL(importer).href : path.split(sep).map(encodeURIComponent).join("/");
  return `${prefix}${from}#${specifier}`;
}

export function packageFrom(asked: string, folder: string): { specifier: string; parentURL: string } | undefined {
  if (!asked.startsWith(prefix)) return undefined;
  const at = asked.indexOf("#");
  return { specifier: asked.slice(at + 1), parentURL: new URL(asked.slice(prefix.length, at), folder).href };
}
