import { readFileSync, statSync } from "node:fs";
import { isAbsolute, join, normalize, resolve, sep } from "node:path";
import type { SourceRoot } from "../compiler/source-packages.ts";
import type { Library } from "./define.ts";

export const chunksDir = "chunks";

const aboutPages: readonly string[] = ["site", "base", "urls", "entry", "redirects", "links", "speculation", "csp", "publicDir", "workers"];
const pageBudgets: readonly string[] = ["pageJs", "pageHtml", "captures"];

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

export function libraryProblem(value: unknown): string | undefined {
  if (!isRecord(value)) return "must be an object with entries, such as { entries: { index: \"src/index.ts\" } }";
  const { entries, mount, ...rest } = value;
  const [unknown] = Object.keys(rest);
  if (unknown !== undefined) return `has no key "${unknown}": its key is entries`;
  if (mount !== undefined) return "has mount, which is not supported";
  if (!isRecord(entries) || Object.keys(entries).length === 0) return "must have entries, an object that maps the name of each output module to its source file";
  const names = new Map<string, string>();
  for (const [name, path] of Object.entries(entries)) {
    if (!/^[A-Za-z0-9_-][\w.-]*$/.test(name)) return `has an entry named "${name}": a name becomes a file, so it is made of letters, digits, "-", "_" and "."`;
    const twin = names.get(name.toLowerCase());
    if (twin !== undefined) return `has the entries "${twin}" and "${name}", which are one file on a disk that ignores case`;
    names.set(name.toLowerCase(), name);
    if (typeof path !== "string") return `has the entry "${name}" with no path: it is a string such as "src/index.ts"`;
    if (!/\.[cm]?tsx?$/.test(path) || /(\.d\.[cm]?ts|\.client\.ts)$/.test(path)) return `has the entry "${name}" at "${path}": an entry is a TypeScript module, not a behaviour or a type declaration`;
    if (isAbsolute(path) || normalize(path).startsWith("..")) return `has the entry "${name}" at "${path}": an entry is a file inside the package, with a path from the config file`;
  }
  return undefined;
}

export const folderOf = (path: string): string => normalize(path).replaceAll("\\", "/").replace(/\/$/, "");

export function besideLibrary(config: Readonly<Record<string, unknown>>): { option: string; reason: string } | undefined {
  const page = aboutPages.find((option) => config[option] !== undefined);
  if (page !== undefined) return { option: page, reason: "is about the pages of a site, and this config builds a library" };
  if (config.scripts === "inline") return { option: "scripts", reason: 'cannot be "inline" for a library, whose scripts are files that its pages share' };
  const budget = isRecord(config.budgets) ? pageBudgets.find((name) => (config.budgets as Record<string, unknown>)[name] !== undefined) : undefined;
  if (budget !== undefined) return { option: "budgets", reason: `has "${budget}", which measures a page of a site: a library has the budget component` };
  if (typeof config.assetsDir === "string" && folderOf(config.assetsDir) === ".") return { option: "assetsDir", reason: "must name a folder inside outDir, which holds what a browser may ask for and none of the server modules" };
  if (typeof config.assetsDir === "string" && folderOf(config.assetsDir).split("/")[0]?.toLowerCase() === chunksDir) {
    return { option: "assetsDir", reason: `cannot be "${chunksDir}", the folder of the modules that the entries of a library share` };
  }
  return undefined;
}

function nameIn(root: string): string | undefined {
  try {
    const { name } = JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as { name?: unknown };
    return typeof name === "string" && name !== "" ? name : undefined;
  } catch {
    return undefined;
  }
}

export function packageOf(library: Omit<Library, "name">, root: string, outDir: string): Library {
  const name = nameIn(root);
  if (name === undefined) throw new Error('Config option "library" needs a package.json with a name beside the config file: the ids of its components are made from it.');
  for (const [entry, path] of Object.entries(library.entries)) {
    if (statSync(resolve(root, path), { throwIfNoEntry: false })?.isFile() !== true) throw new Error(`Config option "library" has the entry "${entry}" at "${path}", which is no file.`);
    if (resolve(root, path).startsWith(resolve(root, outDir) + sep)) throw new Error(`Config option "outDir" is or holds the folder of the entry "${entry}", and a build replaces the whole folder.`);
  }
  return { entries: library.entries, name };
}

export function sourceRootOf(config: { srcDir: string; library?: Library }, root: string): SourceRoot {
  return config.library === undefined ? resolve(root, config.srcDir) : { name: config.library.name, dir: resolve(root) };
}
