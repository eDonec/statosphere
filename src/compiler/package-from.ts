import { isAbsolute, relative, sep } from "node:path";
import { pathToFileURL } from "node:url";

const prefix = "stato-from:";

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
