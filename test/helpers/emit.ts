import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { transformSync } from "esbuild";
import { type Facts, findFact, type Links, linkFacts, moduleFacts, handedIn, tagValues } from "../../src/compiler/analyse/facts.ts";
import { analyse } from "../../src/compiler/analyse/index.ts";
import { type Followed, followPasses, givenPlaces, heldIn, modulePasses, type SitePasses } from "../../src/compiler/analyse/passes.ts";
import { followSite, type Places } from "../../src/compiler/analyse/places.ts";
import type { ModuleModel } from "../../src/compiler/analyse/model.ts";
import type { Diagnostic } from "../../src/compiler/diagnostics/index.ts";
import { type EmitClientResult, emitClient } from "../../src/compiler/emit-client/index.ts";
import { emitPart } from "../../src/compiler/emit-client/parts.ts";
import { type EmitServerResult, emitServer } from "../../src/compiler/emit-server/index.ts";
import { createQueries } from "../../src/compiler/ts/queries.ts";
import { declaredNames, runtimeImports, type SourceFile } from "../../src/compiler/ts/nodes.ts";
import type { GivenPlace } from "../../src/compiler/ts/elements.ts";
import { openSession, type Session } from "../../src/compiler/ts/session.ts";
import { freeNames } from "./free-names.ts";
import { strayValues } from "./slots.ts";
import { throwRefusal } from "./refusal.ts";
import { repoRoot, writeSite } from "./site.ts";

export const emitterTsconfig = JSON.stringify({
  compilerOptions: {
    strict: true,
    jsx: "preserve",
    noEmit: true,
    module: "nodenext",
    moduleResolution: "nodenext",
    lib: ["es2023", "dom"],
    types: ["node"],
    typeRoots: [join(repoRoot, "node_modules", "@types")],
  },
  include: ["**/*.tsx", "**/*.ts", join(repoRoot, "src", "types", "*.d.ts")],
});

export interface Emitted {
  server: EmitServerResult;
  client: EmitClientResult | undefined;
  model: ModuleModel | undefined;
  diagnostics: readonly Diagnostic[];
}

export interface Emitter {
  emit(path: string, options?: { file?: string; pageModule?: boolean; rootLayout?: boolean; dev?: boolean }): Emitted;
  // Emits a module that is refused with one SS1900, which it throws.
  refuse(path: string, options?: Parameters<Emitter["emit"]>[1]): void;
  part(path: string, name: string): { code: string; diagnostics: readonly Diagnostic[] };
  refusePart(path: string, name: string): void;
  readonly session: Session;
  close(): void;
}

function fileOf(specifier: string, importer: string): string | undefined {
  const path = resolve(dirname(importer), specifier);
  return specifier.startsWith(".") && existsSync(path) ? path : undefined;
}

const linksOf = (session: Session) => (live: ReadonlyMap<string, Followed>, places: ReadonlyMap<string, Places> = new Map(), contexts: SitePasses["contexts"] = new Map(), held: Pick<SitePasses, "tags" | "together"> = { tags: new Map(), together: new Map() }): Links => ({
  factsOf: (from) => moduleFacts(session.tree(from)),
  fileOf,
  followedOf: (file, component) => live.get(file)?.get(component),
  placeOf: (file, component) => places.get(file)?.get(component),
  movesOf: (file, context) => contexts.get(file)?.get(context),
  tagsOf: (file, component) => heldIn(held, file, component),
});

export function siteIn(session: Session, root: string, files: readonly string[]): SitePasses & { places: ReadonlyMap<string, Places> } {
  const links = linksOf(session)(new Map());
  const modules = new Map(files.filter((file) => /\.tsx?$/.test(file)).sort().map((file) => [join(root, file), modulePasses(session.tree(join(root, file)), file)]));
  const find = (specifier: string, name: string, importer: string) => {
    const file = fileOf(specifier, importer);
    return file === undefined ? undefined : findFact(file, name, links);
  };
  let found = followPasses(modules, find);
  const named = new Map<string, readonly string[]>();
  const shown = new Map<string, readonly GivenPlace[]>();
  for (let changed = true; changed; ) {
    changed = false;
    for (const [path, module] of modules) {
      const given = handedIn(path, found.tags).filter((name) => module.placed.includes(name));
      const known = named.get(path) ?? [];
      if (given.every((name) => known.includes(name))) continue;
      named.set(path, [...new Set([...known, ...given])].sort());
      session.name(path, named.get(path) as readonly string[]);
      modules.set(path, modulePasses(session.tree(path), relative(root, path).replaceAll("\\", "/")));
      changed = true;
    }
    for (const [path, given] of givenPlaces(modules, find, found.tags)) {
      const known = shown.get(path) ?? [];
      const more = given.filter(({ at, prop }) => !known.some((one) => one.at === at && one.prop === prop));
      if (more.length === 0) continue;
      shown.set(path, [...known, ...more]);
      session.give(path, shown.get(path) as readonly GivenPlace[]);
      modules.set(path, modulePasses(session.tree(path), relative(root, path).replaceAll("\\", "/")));
      changed = true;
    }
    if (changed) found = followPasses(modules, find);
  }
  return followSite(modules, find, found);
}

// The modules that esbuild cannot read as TypeScript without JSX, as the build gives them to it.
export const unread = (modules: Iterable<readonly [path: string, code: string]>): string[] =>
  [...modules].flatMap(([path, code]) => {
    try {
      transformSync(code, { loader: "ts", logLevel: "silent" });
      return [];
    } catch (error) {
      return [`${path}: ${(error as Error).message}`];
    }
  });

export function openEmitter(name: string, files: Readonly<Record<string, string>>): Emitter {
  const root = writeSite(name, { ...files, "tsconfig.json": emitterTsconfig });
  const session = openSession(join(root, "tsconfig.json"));
  const queries = createQueries(session);
  const linksTo = linksOf(session);
  const site = siteIn(session, root, Object.keys(files));
  const { live: followed, places, contexts, tags } = site;
  const factsOf = (path: string): ReadonlyMap<string, Facts> =>
    new Map(
      runtimeImports(session.tree(path)).flatMap((specifier): [string, Facts][] => {
        const file = fileOf(specifier, path);
        return file === undefined || !/\.tsx?$/.test(file) ? [] : [[specifier, linkFacts(file, linksTo(followed, places, contexts, site))]];
      }),
    );
  const written = new Map<string, string>();
  const served = new Map<string, string>();
  const stray: string[] = [];
  const own = new Map<string, ReadonlySet<string>>();
  const keep = (path: string, code: string, tree: SourceFile): string => {
    const key = `${path} (${written.size})`;
    if (code !== "") {
      written.set(key, code);
      own.set(key, new Set(declaredNames(tree).map(({ text }) => text)));
    }
    return code;
  };
  return {
    session,
    emit(path, options) {
      const tree = session.tree(join(root, path));
      const file = options?.file ?? path;
      const pageModule = options?.pageModule ?? true;
      const values = tagValues(join(root, path), site, linksTo(followed, places, contexts, site));
      const own = new Map([...(values ?? [])].map(([component, held]) => [component, { ...held, tags: new Map([...held.tags].map(([tag, found]) => [tag, found.map((value) => ("fact" in value && value.fact.file === join(root, path) ? { fact: { ...value.fact, file: join(root, file) } } : value))])) }]));
      const analysis = analyse({ file, path: join(root, path), root, srcDir: dirname(join(root, file)), tree, session, queries, pageModule, dev: options?.dev ?? false, rootLayout: options?.rootLayout ?? false, facts: factsOf(join(root, path)), followed: followed.get(join(root, path)), places: places.get(join(root, path)), contexts: contexts.get(join(root, path)), tags: own, lost: site.lost.get(join(root, path)) });
      const failed = analysis.diagnostics.some((d) => d.severity === "error");
      const model = failed ? undefined : analysis.model;
      const server = emitServer({
        file,
        sourceText: tree.text,
        tree,
        model,
        pageModule,
        rootLayout: options?.rootLayout ?? false,
        named: handedIn(join(root, path), tags),
        treeOf: (other) => session.tree(join(root, other)),
      });
      const client = model !== undefined && (model.stores.length > 0 || model.components.some((c) => c.live))
        ? emitClient({ sourceText: tree.text, model })
        : undefined;
      keep(path, client?.code ?? "", tree);
      if (![...analysis.diagnostics, ...server.diagnostics].some(({ severity }) => severity === "error")) served.set(`${path} on the server (${served.size})`, server.code);
      if (model !== undefined) stray.push(...strayValues(model).map((found) => `${path} ${found}`));
      return { server, client, model, diagnostics: [...analysis.diagnostics, ...server.diagnostics] };
    },
    refuse(path, options) {
      throwRefusal(this.emit(path, options).diagnostics, root);
    },
    part(path, part) {
      const tree = session.tree(join(root, path));
      const file = path.split("/").at(-1) as string;
      const { model, diagnostics } = analyse({ file, root, srcDir: dirname(join(root, file)), tree, session, queries, pageModule: false, facts: factsOf(join(root, path)), part });
      return { code: diagnostics.some(({ severity }) => severity === "error") ? "" : keep(`${path}#${part}`, emitPart({ sourceText: tree.text, model }).code, tree), diagnostics };
    },
    refusePart(path, name) {
      throwRefusal(this.part(path, name).diagnostics, root);
    },
    // Every module a test had emitted is read for JSX that is left in it, for names that nothing declares, and for first values of another number.
    close() {
      session.close();
      assert.deepEqual(unread([...served, ...written]), []);
      // On the server a module may use any name of Node, and what the compiler adds begins with `$`.
      assert.deepEqual(freeNames(new Map([...written, ...served]), own).filter((found) => !found.includes(" on the server (") || found.includes(": $")), []);
      assert.deepEqual(stray, []);
    },
  };
}
