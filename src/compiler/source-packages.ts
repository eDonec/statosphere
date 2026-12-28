import { readFileSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import { build } from "esbuild";

interface SourcePackage {
  name: string;
  dir: string;
}

export type SourceRoot = string | SourcePackage;

type Nearest = SourcePackage | "other" | undefined;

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
    return statosphere === true && typeof name === "string" && name !== "" ? { name, dir } : "other";
  } catch {
    return "other";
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
  const found = nearestTo(dirname(file));
  return found === "other" ? undefined : found;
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
  const name = specifier.split("/").slice(0, specifier.startsWith("@") ? 2 : 1).join("/");
  if (sourcePackageOf(importer)?.name === name) return true;
  const found = installedFrom(dirname(importer), name);
  return found !== undefined && found !== "other";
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
            const found = await resolver.resolve(specifier, { kind: "import-statement", importer, resolveDir: dirname(importer) });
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
  if (!names(specifier, importer)) return undefined;
  const file = await resolveInPackage(specifier, importer, root, "node");
  return file === undefined || sourcePackageOf(file) === undefined ? undefined : file;
}
