import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { type Expression, isShorthandPropertyAssignment, type Node, ScriptKind, type SourceFile, type SyntaxKind } from "typescript/ast";
import { createFileSystemLayer } from "typescript/fs";
import { API, type Project, type Signature, SignatureKind, type Snapshot, type Type, type TypeReference } from "typescript/sync";
import { callOf, callsInRows, callsInside, shorthandOf, showCalls } from "./calls.ts";
import { type GivenPlace, showGiven } from "./elements.ts";
import { nameFunctions } from "./nodes.ts";
import { type ConfigStamps, stampOf, stampsOf } from "./configs.ts";
import { isSignature } from "./nodes.ts";

export interface DeclarationSite {
  file: string;
  kind: SyntaxKind;
  start: number | undefined;
  end: number | undefined;
}

export interface TypeProperties {
  members: readonly { name: string; type: Type }[];
  // The types of the values under any other name, asked only of a type with no named member.
  indexed: readonly Type[];
  signatures: number;
  declaredIn: string | undefined;
}

export interface CompilerDiagnostic {
  file: string;
  start: number;
  end: number;
  code: number;
  message: string;
}

// The `paths` of a config with what it extends. `baseUrl` is one more place that esbuild looks in.
export interface PathAliases {
  paths: Readonly<Record<string, readonly string[]>>;
  from: string;
  baseUrl?: string;
}

export interface Session {
  files(): readonly string[];
  tree(file: string): SourceFile;
  types(nodes: readonly Node[]): readonly Type[];
  // The type that the place of each expression declares, such as that of the prop it is given to.
  declared(nodes: readonly Expression[]): readonly (Type | undefined)[];
  returned(functions: readonly Node[]): readonly (Type | undefined)[];
  typeToString(type: Type): string;
  declarations(nodes: readonly Node[], ownFile: string): readonly (readonly DeclarationSite[])[];
  unionMembers(type: Type): readonly Type[] | undefined;
  intersectionMembers(type: Type): readonly Type[] | undefined;
  constraints(types: readonly Type[]): readonly (Type | undefined)[];
  properties(type: Type): TypeProperties;
  elementTypes(type: Type): readonly Type[] | undefined;
  generation(): number;
  diagnostics(): readonly CompilerDiagnostic[];
  syntaxErrors(file: string): readonly CompilerDiagnostic[];
  // Which functions of a file are components, beside those with the name of one.
  name(file: string, functions: readonly string[]): void;
  // Which uses in a file give an element that the component adds to.
  give(file: string, places: readonly GivenPlace[]): void;
  // Takes back what every call of the two above said.
  forgetUses(): void;
  changed(files: readonly string[], moved?: readonly string[]): void;
  // Gives the text of a module that no file holds, or takes it back; says whether that is new. Such a module has a tree, and types once it is included.
  provide(file: string, module: { text: string; loader: keyof typeof scriptKinds } | undefined): boolean;
  provides(file: string): boolean;
  // Makes such modules part of the project under the file names given, or no longer where there is none.
  include(files: ReadonlyMap<string, string | undefined>): void;
  aliases(configFile: string): PathAliases;
  // What a config, its own if none is named, and those it extends add up to on the disk now.
  settings(configFile?: string): string;
  close(): void;
}

interface ConfigOptions {
  paths?: Record<string, string[]>;
  pathsBasePath?: string;
  baseUrl?: string;
}

export interface SessionOptions {
  createApi?: (cwd: string) => API;
}

const scriptKinds = { js: ScriptKind.JS, jsx: ScriptKind.JSX, ts: ScriptKind.TS, tsx: ScriptKind.TSX };

interface Provided {
  text: string;
  loader: keyof typeof scriptKinds;
  tree?: SourceFile;
}

interface Open {
  api: API;
  snapshot: Snapshot;
  project: Project;
}

export function startApi(cwd: string): API {
  return new API({ cwd });
}

function isProcessExit(error: unknown): boolean {
  return error instanceof Error && ["EPIPE", "EBADF"].includes((error as NodeJS.ErrnoException).code ?? "");
}

type Found = ReturnType<Project["checker"]["getShorthandAssignmentValueSymbol"]>;

const shorthandAt = (node: Node): Node | undefined => shorthandOf(node) ?? (isShorthandPropertyAssignment(node.parent) && node.parent.name === node ? node.parent : undefined);

function nodeKey(node: Node): string {
  return `${node.kind}:${node.pos}:${node.end}`;
}

const indexes = new WeakMap<SourceFile, ReadonlyMap<string, Node>>();

function nodesOf(tree: SourceFile): ReadonlyMap<string, Node> {
  const known = indexes.get(tree);
  if (known !== undefined) return known;
  const byKey = new Map<string, Node>();
  const index = (node: Node): undefined => {
    const key = nodeKey(node);
    if (!byKey.has(key)) byKey.set(key, node);
    node.forEachChild(index);
    return undefined;
  };
  index(tree);
  indexes.set(tree, byKey);
  return byKey;
}

const starterConfig = `{
  "compilerOptions": {
    "jsx": "preserve",
    "jsxImportSource": "statosphere",
    "types": ["statosphere"],
    "module": "esnext",
    "moduleResolution": "bundler",
    "strict": true
  }
}`;

export function openSession(tsconfigPath: string, options?: SessionOptions): Session {
  const config = resolve(tsconfigPath);
  const cwd = dirname(config);
  if (!existsSync(config)) throw new Error(`There is no \`tsconfig.json\` in ${cwd}. Create it with this text:\n\n${starterConfig}`);
  const createApi = options?.createApi ?? startApi;
  let state: Open | undefined;
  let generation = 0;
  let closed = false;
  const functions = new Map<string, readonly string[]>();
  const places = new Map<string, readonly GivenPlace[]>();
  const prepare = (tree: SourceFile, file: string): void => {
    showGiven(tree, places.get(file) ?? []);
    nameFunctions(tree, functions.get(file) ?? []);
  };
  const treeGeneration = new WeakMap<SourceFile, number>();
  const given = new Map<string, { tree: SourceFile; from: readonly unknown[] }>();
  const shown = new Map<string, { own: SourceFile; tree: SourceFile; answers: readonly boolean[]; generation: number }>();
  const provided = new Map<string, Provided>();
  const included = new Map<string, { name: string; text: string }>();
  const dropped = new Set<string>();
  const parsed = new Map<string, { stamps: ConfigStamps["stamps"]; options: ConfigOptions }>();

  // TypeScript lists every file of the project for its answer, so it is asked again only when a config has changed.
  const optionsOf = (configFile: string): ConfigOptions => {
    const known = parsed.get(configFile);
    if (known?.stamps.every(([file, stamp]) => stampOf(file) === stamp) === true) return known.options;
    return run([configFile], ({ api }) => {
      const { stamps, whole } = stampsOf(configFile, (file) => api.readConfigFile(file).config);
      const options: ConfigOptions = api.parseConfigFile(configFile).options;
      if (whole) parsed.set(configFile, { stamps, options });
      else parsed.delete(configFile);
      return options;
    });
  };

  const nameOf = (file: string): string | undefined => {
    const found = included.get(file);
    return found !== undefined && found.text === provided.get(file)?.text ? found.name : undefined;
  };

  // The project as its config names it, with the modules no file holds beside it.
  const layerOf = (api: API) => {
    const text = readFileSync(config, "utf8");
    const own = api.parseConfigFileTextToJson(config, text).config as object;
    const files = [...included.values()];
    const all = [...api.parseConfigFile(config).fileNames, ...files.map(({ name }) => name)];
    return createFileSystemLayer([[config, files.length === 0 ? text : JSON.stringify({ ...own, include: [], files: all })], ...files.map(({ name, text }) => [name, text] as const)], { removedPaths: [...dropped] });
  };

  const providedTree = (file: string, module: Provided): SourceFile => {
    module.tree ??= run([file], ({ api }) => api.createSourceFile(file, module.text, { scriptKind: scriptKinds[module.loader] }).sourceFile);
    return module.tree;
  };

  const open = (): Open => {
    if (closed) throw new Error(`The TypeScript session for ${config} is closed.`);
    if (state !== undefined) return state;
    const api = createApi(cwd);
    try {
      const snapshot = api.createSnapshot({ openProjects: [config], ...(included.size === 0 ? {} : { fileSystem: layerOf(api) }) });
      const project = snapshot.getConfiguredProject(config);
      if (project === undefined) throw new Error(`TypeScript did not open the project ${config}.`);
      state = { api, snapshot, project };
      return state;
    } catch (error) {
      discard(api);
      throw error;
    }
  };

  const discard = (api: API): void => {
    try {
      api.close();
    } catch (error) {
      if (!isProcessExit(error)) throw error;
    }
  };

  const restart = (): void => {
    const previous = state;
    state = undefined;
    generation += 1;
    if (previous !== undefined) discard(previous.api);
  };

  const run = <T>(subject: readonly string[], request: (current: Open) => T): T => {
    try {
      return request(open());
    } catch (error) {
      if (!isProcessExit(error)) throw error;
    }
    restart();
    try {
      return request(open());
    } catch (error) {
      if (!isProcessExit(error)) throw error;
      restart();
      throw new Error(`The TypeScript compiler exited twice while working on ${subject.join(", ")}.`, {
        cause: error,
      });
    }
  };

  const aboutType = <T>(request: (current: Open) => T): T => {
    try {
      return request(open());
    } catch (error) {
      if (!isProcessExit(error)) throw error;
      restart();
      throw new Error("The TypeScript compiler exited after this type was fetched; ask for the types again.", {
        cause: error,
      });
    }
  };

  const plain = (found: ReturnType<Project["program"]["getSyntacticDiagnostics"]>[number]): CompilerDiagnostic => ({
    file: found.fileName ?? config,
    start: found.pos,
    end: found.end,
    code: found.code,
    message: found.text,
  });

  const sourceFile = (current: Open, file: string): SourceFile => {
    const tree = current.project.program.getSourceFile(file);
    if (tree === undefined) throw new Error(`${file} is not part of the project ${config}.`);
    return tree;
  };

  const makesJsx = ({ api, project: { checker } }: Open, calls: readonly Node[]): readonly boolean[] => {
    const isHtml = (type: Type): boolean => type.isUnionType() ? type.getTypes().some(isHtml) : type.getSymbol()?.name === "Html";
    return (api.batch(...calls.map((call) => checker.getTypeAtLocation.gen(call))) as readonly Type[]).map(isHtml);
  };

  // What such a call makes may change with another module, so the tree is a copy, made again when it does, and the project's own stays as it is.
  const shownBy = (current: Open, file: string, own: SourceFile): SourceFile => {
    const known = shown.get(file);
    if (known?.own === own && known.generation === generation) return known.tree;
    const answers = makesJsx(current, [...callsInside(own), ...callsInRows(own)]);
    if (known?.tree.text === own.text && known.answers.every((answer, index) => answer === answers[index])) {
      Object.assign(known, { own, generation });
      return known.tree;
    }
    const loader = /\.[cm]?(jsx?|tsx?)$/.exec(file)?.[1] as keyof typeof scriptKinds;
    // The API hands back one tree for one name and text, so the copy has a name of its own there.
    const { sourceFile: copy } = current.api.createSourceFile(`${own.fileName}.${answers.map(Number).join("")}`, own.text, { scriptKind: scriptKinds[loader] });
    Object.defineProperty(copy, "fileName", { value: own.fileName, configurable: true });
    const tree = showCalls(copy, answers);
    treeGeneration.set(tree, -1);
    shown.set(file, { own, tree, answers, generation });
    return tree;
  };

  const currentNodes = (current: Open, given: readonly Node[], file: string): readonly Node[] => {
    const nodes = given.map(callOf);
    const owner = nodes[0]?.getSourceFile();
    if (owner === undefined || (treeGeneration.get(owner) ?? generation) === generation) return nodes;
    const tree = sourceFile(current, file);
    treeGeneration.set(tree, generation);
    const byKey = nodesOf(tree);
    return nodes.map((node) => {
      const found = byKey.get(nodeKey(node));
      if (found === undefined) throw new Error(`${file} changed after its nodes were fetched; ask for its tree again.`);
      return found;
    });
  };

  const advance = (current: Open, changes: NonNullable<Parameters<Snapshot["update"]>[0]>): void => {
    const snapshot = current.snapshot.update({ ...changes, ensurePrograms: true });
    current.snapshot.dispose();
    const project = snapshot.getConfiguredProject(config);
    if (project === undefined) throw new Error(`TypeScript did not reopen the project ${config}.`);
    state = { api: current.api, snapshot, project };
    generation += 1;
  };

  const treeOf = (file: string): SourceFile => {
    const module = provided.get(file);
    const name = nameOf(file);
    if (module !== undefined && name === undefined) {
      const tree = showCalls(providedTree(file, module));
      prepare(tree, file);
      return tree;
    }
    return run([file], (current) => {
      const own = sourceFile(current, name ?? file);
      const tree = callsInside(own).length + callsInRows(own).length === 0 ? showCalls(own) : shownBy(current, file, own);
      if (tree === own) treeGeneration.set(tree, generation);
      prepare(tree, file);
      return tree;
    });
  };

  return {
    files() {
      const names = new Set([...included.values()].map(({ name }) => resolve(name)));
      return run([config], (current) => current.project.program.getSourceFileNames()).filter((file) => names.size === 0 || !names.has(resolve(file)));
    },
    tree(file) {
      const deciding = (): readonly unknown[] => [state?.snapshot, generation, provided.get(file), included.get(file), functions.get(file), places.get(file)];
      const known = given.get(file);
      const now = deciding();
      if (known?.from.every((one, index) => one === now[index]) === true) return known.tree;
      const tree = treeOf(file);
      given.set(file, { tree, from: deciding() });
      return tree;
    },
    types(nodes) {
      const first = nodes[0];
      if (first === undefined) return [];
      const file = first.getSourceFile().fileName;
      return run([file], (current) => current.project.checker.getTypeAtLocation(currentNodes(current, nodes, file)));
    },
    declared(nodes) {
      const file = nodes[0]?.getSourceFile().fileName;
      if (file === undefined) return [];
      return run([file], (current) => {
        const { checker } = current.project;
        return current.api.batch(...(currentNodes(current, nodes, file) as Expression[]).map((node) => checker.getContextualType.gen(node))) as (Type | undefined)[];
      });
    },
    returned(functions) {
      const file = functions[0]?.getSourceFile().fileName;
      if (file === undefined) return [];
      return run([file], (current) => {
        const { checker } = current.project;
        const types = checker.getTypeAtLocation(currentNodes(current, functions, file));
        const signatures = current.api.batch(...types.map((type) => checker.getSignaturesOfType.gen(type, SignatureKind.Call))) as (readonly Signature[])[];
        const single = signatures.flatMap(([only, second], at) => (only === undefined || second !== undefined ? [] : [{ only, at }]));
        const answers = single.length === 0 ? [] : (current.api.batch(...single.map(({ only }) => checker.getReturnTypeOfSignature.gen(only))) as Type[]);
        const found = new Map(single.map(({ at }, index) => [at, answers[index]]));
        return functions.map((_, at) => found.get(at));
      });
    },
    typeToString(type) {
      return aboutType((current) => current.project.checker.typeToString(type));
    },
    declarations(nodes, ownFile) {
      const first = nodes[0];
      if (first === undefined) return [];
      const file = first.getSourceFile().fileName;
      return run([file], (current) => {
        const own = sourceFile(current, ownFile).path;
        const checker = current.project.checker;
        const asked = currentNodes(current, nodes, file);
        const shorthands = asked.flatMap((node, index) =>
          shorthandAt(node) === undefined ? [] : [index],
        );
        const [located, ...values] = current.api.batch(
          checker.getSymbolAtLocation.gen(asked),
          ...shorthands.map((index) => checker.getShorthandAssignmentValueSymbol.gen(shorthandAt(asked[index] as Node) as Node)),
        ) as [Found[], ...Found[]];
        const symbols = [...located];
        shorthands.forEach((index, at) => {
          symbols[index] = values[at];
        });
        return symbols.map((symbol) => {
          const found = (symbol?.declarations ?? []).map((handle) => ({ handle, node: handle.path === own ? handle.resolve() : undefined }));
          const written = found.filter(({ node }) => node === undefined || !isSignature(node));
          return (written.length > 0 ? written : found).map(({ handle, node }): DeclarationSite => ({ file: handle.path, kind: handle.kind, start: node?.getStart(), end: node?.end }));
        });
      });
    },
    unionMembers(type) {
      if (!type.isUnionType()) return undefined;
      return aboutType(() => type.getTypes());
    },
    intersectionMembers(type) {
      if (!type.isIntersectionType()) return undefined;
      return aboutType(() => type.getTypes());
    },
    constraints(types) {
      if (types.length === 0) return [];
      return aboutType(({ api, project }) => api.batch(...types.map((type) => project.checker.getBaseConstraintOfType.gen(type))));
    },
    properties(type) {
      return aboutType((current) => {
        const checker = current.project.checker;
        const symbols = checker.getPropertiesOfType(type);
        const types = symbols.length === 0 ? [] : checker.getTypeOfSymbol(symbols);
        const signatures =
          checker.getSignaturesOfType(type, SignatureKind.Call).length +
          checker.getSignaturesOfType(type, SignatureKind.Construct).length;
        return {
          members: symbols.map((symbol, index) => ({ name: symbol.name, type: types[index] as Type })),
          indexed: symbols.length === 0 ? checker.getIndexInfosOfType(type).map(({ valueType }) => valueType) : [],
          signatures,
          declaredIn: type.getSymbol()?.declarations[0]?.path,
        };
      });
    },
    elementTypes(type) {
      if (!type.isTypeReference()) return undefined;
      return aboutType((current) => {
        const checker = current.project.checker;
        if (!type.isTupleType() && !checker.isArrayType(type)) return undefined;
        return checker.getTypeArguments(type as TypeReference);
      });
    },
    generation() {
      return generation;
    },
    diagnostics() {
      return run([config], (current) => {
        const program = current.project.program;
        return [...program.getSyntacticDiagnostics(), ...program.getSemanticDiagnostics()].map(plain);
      });
    },
    syntaxErrors(file) {
      return run([file], (current) => current.project.program.getSyntacticDiagnostics(nameOf(file) ?? file).map(plain));
    },
    give(file, given) {
      if (given.length === 0) places.delete(file);
      else places.set(file, given);
    },
    name(file, names) {
      if (names.length === 0) functions.delete(file);
      else functions.set(file, names);
    },
    forgetUses() {
      functions.clear();
      places.clear();
    },
    changed(files, moved = []) {
      if (files.length + moved.length === 0) return;
      run([...files, ...moved], (current) => {
        if (moved.length === 0) advance(current, { fileNotifications: { changed: [...files] } });
        else advance(current, { fileNotifications: { invalidateAll: true }, ...(included.size === 0 ? {} : { fileSystem: layerOf(current.api) }) });
      });
    },
    provide(file, module) {
      const known = provided.get(file);
      if (known?.text === module?.text && known?.loader === module?.loader) return false;
      if (module === undefined) provided.delete(file);
      else provided.set(file, { text: module.text, loader: module.loader });
      return true;
    },
    provides: (file) => provided.has(file),
    include(files) {
      const changed: string[] = [config];
      for (const [file, name] of files) {
        const known = included.get(file);
        const text = provided.get(file)?.text;
        if (known?.name === name && known?.text === (name === undefined ? undefined : text)) continue;
        if (known !== undefined) {
          included.delete(file);
          dropped.add(known.name);
          changed.push(known.name);
        }
        if (name === undefined || text === undefined) continue;
        included.set(file, { name, text });
        dropped.delete(name);
        changed.push(name);
      }
      if (changed.length === 1 || state === undefined) return;
      run(changed, (current) => advance(current, { fileSystem: layerOf(current.api), fileNotifications: { changed } }));
    },
    aliases(configFile) {
      const { paths = {}, pathsBasePath, baseUrl } = optionsOf(configFile);
      return { paths, from: baseUrl ?? pathsBasePath ?? dirname(configFile), ...(baseUrl === undefined ? {} : { baseUrl }) };
    },
    settings: (configFile = config) => JSON.stringify(optionsOf(configFile)),
    close() {
      if (closed) return;
      closed = true;
      const previous = state;
      state = undefined;
      if (previous !== undefined) discard(previous.api);
    },
  };
}
