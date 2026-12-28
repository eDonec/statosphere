import { existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { isShorthandPropertyAssignment, type Node, ScriptKind, type SourceFile, type SyntaxKind } from "typescript/ast";
import { API, type Project, SignatureKind, type Snapshot, type Type, type TypeReference } from "typescript/sync";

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

export interface Session {
  files(): readonly string[];
  tree(file: string): SourceFile;
  types(nodes: readonly Node[]): readonly Type[];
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
  changed(files: readonly string[], moved?: readonly string[]): void;
  // Gives the text of a module that no file holds, or takes it back; says whether that is new. Such a module has a tree and no types.
  provide(file: string, module: { text: string; loader: keyof typeof scriptKinds } | undefined): boolean;
  close(): void;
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

function nodeKey(node: Node): string {
  return `${node.kind}:${node.pos}:${node.end}`;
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
  const treeGeneration = new WeakMap<SourceFile, number>();
  const provided = new Map<string, Provided>();

  const providedTree = (file: string, module: Provided): SourceFile => {
    module.tree ??= run([file], ({ api }) => api.createSourceFile(file, module.text, { scriptKind: scriptKinds[module.loader] }).sourceFile);
    return module.tree;
  };

  const open = (): Open => {
    if (closed) throw new Error(`The TypeScript session for ${config} is closed.`);
    if (state !== undefined) return state;
    const api = createApi(cwd);
    try {
      const snapshot = api.createSnapshot({ openProjects: [config] });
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

  const currentNodes = (current: Open, nodes: readonly Node[], file: string): readonly Node[] => {
    const owner = nodes[0]?.getSourceFile();
    if (owner === undefined || (treeGeneration.get(owner) ?? generation) === generation) return nodes;
    const byKey = new Map<string, Node>();
    const tree = sourceFile(current, file);
    treeGeneration.set(tree, generation);
    const index = (node: Node): undefined => {
      const key = nodeKey(node);
      if (!byKey.has(key)) byKey.set(key, node);
      node.forEachChild(index);
      return undefined;
    };
    index(tree);
    return nodes.map((node) => {
      const found = byKey.get(nodeKey(node));
      if (found === undefined) throw new Error(`${file} changed after its nodes were fetched; ask for its tree again.`);
      return found;
    });
  };

  return {
    files() {
      return run([config], (current) => current.project.program.getSourceFileNames());
    },
    tree(file) {
      const module = provided.get(file);
      if (module !== undefined) return providedTree(file, module);
      return run([file], (current) => {
        const tree = sourceFile(current, file);
        treeGeneration.set(tree, generation);
        return tree;
      });
    },
    types(nodes) {
      const first = nodes[0];
      if (first === undefined) return [];
      const file = first.getSourceFile().fileName;
      return run([file], (current) => current.project.checker.getTypeAtLocation(currentNodes(current, nodes, file)));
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
          isShorthandPropertyAssignment(node.parent) && node.parent.name === node ? [index] : [],
        );
        const [located, ...values] = current.api.batch(
          checker.getSymbolAtLocation.gen(asked),
          ...shorthands.map((index) => checker.getShorthandAssignmentValueSymbol.gen((asked[index] as Node).parent)),
        ) as [Found[], ...Found[]];
        const symbols = [...located];
        shorthands.forEach((index, at) => {
          symbols[index] = values[at];
        });
        return symbols.map((symbol) =>
          (symbol?.declarations ?? []).map((handle): DeclarationSite => {
            const node = handle.path === own ? handle.resolve() : undefined;
            return { file: handle.path, kind: handle.kind, start: node?.getStart(), end: node?.end };
          }),
        );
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
      return run([file], (current) => current.project.program.getSyntacticDiagnostics(file).map(plain));
    },
    changed(files, moved = []) {
      if (files.length + moved.length === 0) return;
      run([...files, ...moved], (current) => {
        const snapshot = current.snapshot.update({
          fileNotifications: moved.length > 0 ? { invalidateAll: true } : { changed: [...files] },
          ensurePrograms: true,
        });
        current.snapshot.dispose();
        const project = snapshot.getConfiguredProject(config);
        if (project === undefined) throw new Error(`TypeScript did not reopen the project ${config}.`);
        state = { api: current.api, snapshot, project };
        generation += 1;
      });
    },
    provide(file, module) {
      const known = provided.get(file);
      if (known?.text === module?.text && known?.loader === module?.loader) return false;
      if (module === undefined) provided.delete(file);
      else provided.set(file, { text: module.text, loader: module.loader });
      return true;
    },
    close() {
      if (closed) return;
      closed = true;
      const previous = state;
      state = undefined;
      if (previous !== undefined) discard(previous.api);
    },
  };
}
