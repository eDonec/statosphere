import { readFileSync } from "node:fs";
import { dirname, isAbsolute, join, relative, sep } from "node:path";
import { build } from "esbuild";
import { onlyTheSiteHas as onlyOnDisk, packageNameOf } from "./package-from.ts";

interface SourcePackage {
  name: string;
  dir: string;
}

export type SourceRoot = string | SourcePackage;

// `name` only where the package ships source.
type Nearest = { name?: string; dir: string } | undefined;

const nearest = new Map<string, Nearest>();
const installed = new Map<string, Nearest>();

export function forgetPackages(): void {
  nearest.clear();
  installed.clear();
}

function readPackage(dir: string): Nearest {
  let text: string;
  try {
    text = readFileSync(join(dir, "package.json"), "utf8");
  } catch {
    return undefined;
  }
  try {
    const { name, statosphere } = JSON.parse(text) as { name?: unknown; statosphere?: unknown };
    return statosphere === true && typeof name === "string" && name !== "" ? { name, dir } : { dir };
  } catch {
    return { dir };
  }
}

function nearestTo(dir: string): Nearest {
  if (nearest.has(dir)) return nearest.get(dir);
  const up = dirname(dir);
  const found = readPackage(dir) ?? (up === dir ? undefined : nearestTo(up));
  nearest.set(dir, found);
  return found;
}

export function sourcePackageOf(file: string): SourcePackage | undefined {
  const { name, dir } = nearestTo(dirname(file)) ?? {};
  return name === undefined || dir === undefined ? undefined : { name, dir };
}

export const packageFolderOf = (file: string): string | undefined => nearestTo(dirname(file))?.dir;

// Whether Node may find other packages from a file than from the folder of the site.
export function isOutside(root: string, file: string): boolean {
  const inside = relative(root, file);
  return isAbsolute(inside) || inside.startsWith(`..${sep}`) || nearestTo(dirname(file))?.dir !== nearestTo(root)?.dir;
}

// As what is installed was at the start of this rebuild. A folder above a file of the site is never missed by it.
export function onlyTheSiteHas(specifier: string, importer: string, root: string): boolean {
  const inside = relative(root, importer);
  if (!isAbsolute(inside) && !inside.startsWith(`..${sep}`)) return false;
  return onlyOnDisk(specifier, importer, root, (name, folder) => installedFrom(folder, name) !== undefined);
}

export function modulePath(srcDir: SourceRoot, path: string): string {
  const found = sourcePackageOf(path);
  const home = typeof srcDir === "string" ? srcDir : srcDir.dir;
  const own = found === undefined || home === found.dir || home.startsWith(found.dir + sep);
  const inside = relative(own ? home : found.dir, path).split(sep).join("/");
  if (!own) return `${found.name}/${inside}`;
  return typeof srcDir === "string" ? inside : `${srcDir.name}/${inside}`;
}

function names(specifier: string, importer: string): boolean {
  if (/^[a-z][a-z\d+.-]*:/i.test(specifier)) return false;
  if (specifier.startsWith("#")) return sourcePackageOf(importer) !== undefined;
  const name = packageNameOf(specifier);
  if (sourcePackageOf(importer)?.name === name) return true;
  return installedFrom(dirname(importer), name)?.name !== undefined;
}

function installedFrom(dir: string, name: string): Nearest {
  const key = join(dir, "node_modules", name);
  if (installed.has(key)) return installed.get(key);
  const up = dirname(dir);
  const found = readPackage(key) ?? (up === dir ? undefined : installedFrom(up, name));
  installed.set(key, found);
  return found;
}

// The server graph keeps packages external, so a file of one is asked of a build that does not.
export async function resolveInPackage(specifier: string, importer: string, root: string, platform: "node" | "browser"): Promise<string | undefined> {
  let file: string | undefined;
  await build({
    stdin: { contents: "" },
    absWorkingDir: root,
    write: false,
    logLevel: "silent",
    platform,
    plugins: [
      {
        name: "statosphere-packages",
        setup(resolver) {
          resolver.onStart(async () => {
            const own = await resolver.resolve(specifier, { kind: "import-statement", importer, resolveDir: dirname(importer) });
            const found = own.errors.length > 0 && onlyTheSiteHas(specifier, importer, root) ? await resolver.resolve(specifier, { kind: "import-statement", resolveDir: root }) : own;
            if (found.errors.length === 0 && !found.external) file = found.path;
            return { errors: found.errors };
          });
        },
      },
    ],
  });
  return file;
}

export async function resolveSourcePackage(specifier: string, importer: string, root: string): Promise<string | undefined> {
  if (!names(specifier, importer) && !(onlyTheSiteHas(specifier, importer, root) && names(specifier, join(root, "package.json")))) return undefined;
  const file = await resolveInPackage(specifier, importer, root, "node");
  return file === undefined || sourcePackageOf(file) === undefined ? undefined : file;
}
