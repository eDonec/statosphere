import { dirname, resolve } from "node:path";
import type { Node, SourceFile } from "typescript/ast";
import { API, type Project, type Snapshot, type Type } from "typescript/sync";

export interface Session {
  files(): readonly string[];
  tree(file: string): SourceFile;
  types(nodes: readonly Node[]): readonly Type[];
  typeToString(type: Type): string;
  changed(files: readonly string[]): void;
  close(): void;
}

export interface SessionOptions {
  createApi?: (cwd: string) => API;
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
  return error instanceof Error && (error as NodeJS.ErrnoException).code === "EPIPE";
}

function nodeKey(node: Node): string {
  return `${node.kind}:${node.pos}:${node.end}`;
}

export function openSession(tsconfigPath: string, options?: SessionOptions): Session {
  const config = resolve(tsconfigPath);
  const cwd = dirname(config);
  const createApi = options?.createApi ?? startApi;
  let state: Open | undefined;
  let generation = 0;
  let closed = false;
  const treeGeneration = new WeakMap<SourceFile, number>();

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
      if (found === undefined) throw new Error(`${file} changed on disk while the TypeScript compiler restarted.`);
      return found;
    });
  };

  return {
    files() {
      return run([config], (current) => current.project.program.getSourceFileNames());
    },
    tree(file) {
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
      const current = open();
      try {
        return current.project.checker.typeToString(type);
      } catch (error) {
        if (!isProcessExit(error)) throw error;
        restart();
        throw new Error("The TypeScript compiler exited after this type was fetched; ask for the types again.", {
          cause: error,
        });
      }
    },
    changed(files) {
      if (files.length === 0) return;
      run(files, (current) => {
        const snapshot = current.snapshot.update({
          fileNotifications: { changed: [...files] },
          ensurePrograms: true,
        });
        current.snapshot.dispose();
        const project = snapshot.getConfiguredProject(config);
        if (project === undefined) throw new Error(`TypeScript did not reopen the project ${config}.`);
        state = { api: current.api, snapshot, project };
      });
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
