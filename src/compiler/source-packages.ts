import { readFileSync } from "node:fs";
import { dirname, extname, isAbsolute, join, relative, resolve, sep } from "node:path";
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

type Platform = "node" | "browser";

interface Question {
  specifier: string;
  importer: string;
}

// The server graph keeps packages external, so a file of one is asked of a build that does not.
async function resolveAlone({ specifier, importer }: Question, root: string, platform: Platform): Promise<string | undefined> {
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

const asksPrefix = "asks:";

async function resolveTogether(questions: readonly Question[], root: string, platform: Platform): Promise<ReadonlyMap<Question, string>> {
  const folders = [...new Set(questions.map(({ importer }) => dirname(importer)))];
  const specifiers = folders.map(() => new Set<string>());
  for (const { specifier, importer } of questions) specifiers[folders.indexOf(dirname(importer))]?.add(specifier);
  const files = new Map<string, string>();
  const { metafile } = await build({
    entryPoints: folders.map((_, index) => `${asksPrefix}${index}`),
    absWorkingDir: root,
    outdir: root,
    bundle: true,
    format: "esm",
    write: false,
    metafile: true,
    logLevel: "silent",
    platform,
    plugins: [
      {
        name: "statosphere-packages",
        setup(resolver) {
          resolver.onResolve({ filter: /^asks:/ }, ({ path, kind }) => (kind === "entry-point" ? { path: path.slice(asksPrefix.length), namespace: "asks" } : undefined));
          resolver.onLoad({ filter: /.*/, namespace: "asks" }, ({ path }) => ({ contents: [...(specifiers[Number(path)] ?? [])].map((specifier) => `import(${JSON.stringify(specifier)}).catch(() => {});`).join("\n"), resolveDir: folders[Number(path)] ?? root, loader: "js" }));
          resolver.onLoad({ filter: /.*/, namespace: "file" }, ({ path, suffix }) => {
            if (suffix === "") files.set(resolve(path), path);
            return { contents: "", loader: "js" };
          });
        },
      },
    ],
  });
  const found = new Map<string, string>();
  for (const [index] of folders.entries()) {
    for (const { original, path, external } of metafile.inputs[`${asksPrefix}${index}`]?.imports ?? []) {
      const file = external === true ? undefined : files.get(resolve(root, path));
      if (original !== undefined && file !== undefined) found.set(`${index}\n${original}`, file);
    }
  }
  return new Map(questions.flatMap((question) => {
    const file = found.get(`${folders.indexOf(dirname(question.importer))}\n${question.specifier}`);
    return file === undefined ? [] : [[question, file] as const];
  }));
}

interface Asked extends Question {
  answer(file: string | undefined | Promise<string | undefined>): void;
}

const asked = new Map<string, Asked[]>();

async function answerAll(key: string, root: string, platform: Platform): Promise<void> {
  for (let waiting = asked.get(key) ?? []; waiting.length > 0; waiting = asked.get(key) ?? []) {
    asked.set(key, []);
    const found = await resolveTogether(waiting, root, platform).catch(() => new Map<Question, string>());
    for (const question of waiting) question.answer(found.get(question) ?? resolveAlone(question, root, platform));
  }
  asked.delete(key);
}

export function resolveInPackage(specifier: string, importer: string, root: string, platform: Platform): Promise<string | undefined> {
  const key = `${platform}\n${root}`;
  return new Promise((answer) => {
    const waiting = asked.get(key);
    const question = { specifier, importer, answer };
    if (waiting !== undefined) {
      waiting.push(question);
      return;
    }
    asked.set(key, [question]);
    setImmediate(() => void answerAll(key, root, platform));
  });
}

export function sideEffectsOf(file: string): boolean | undefined {
  const { dir } = nearestTo(dirname(file)) ?? {};
  if (dir === undefined) return undefined;
  let sideEffects: unknown;
  try {
    ({ sideEffects } = JSON.parse(readFileSync(join(dir, "package.json"), "utf8")) as { sideEffects?: unknown });
  } catch {
    return undefined;
  }
  if (sideEffects === undefined || typeof sideEffects === "boolean") return sideEffects ?? true;
  const isOther = (pattern: unknown): boolean => typeof pattern === "string" && /^\.\w+$/.test(extname(pattern)) && extname(pattern) !== extname(file);
  return Array.isArray(sideEffects) && sideEffects.every(isOther) ? false : undefined;
}

export async function resolveSourcePackage(specifier: string, importer: string, root: string): Promise<string | undefined> {
  if (!names(specifier, importer) && !(onlyTheSiteHas(specifier, importer, root) && names(specifier, join(root, "package.json")))) return undefined;
  const file = await resolveInPackage(specifier, importer, root, "node");
  return file === undefined || sourcePackageOf(file) === undefined ? undefined : file;
}
