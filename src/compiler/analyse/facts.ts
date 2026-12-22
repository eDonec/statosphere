import {
  type ComponentFunction,
  componentFunctions,
  type ExportEdges,
  exportEdges,
  exportedComponents,
  isHostTag,
  isJsxAttribute,
  type JsxTagged,
  jsxAttributeName,
  jsxTagName,
  runeOf,
  type SourceFile,
} from "../ts/nodes.ts";
import { ownNodes } from "./components.ts";

export type Liveness = "live" | "static" | "unknown";

export type Facts = ReadonlyMap<string, Liveness>;

export interface ModuleFacts extends ExportEdges {
  components: Facts;
}

interface Found {
  origin: string;
  liveness: Liveness | undefined;
}

const liveRunes: ReadonlySet<string | undefined> = new Set(["$state", "$effect", "$client"]);

function livenessOf(fn: ComponentFunction, components: ReadonlyMap<string, unknown>): Liveness {
  let found: Liveness = "static";
  ownNodes(fn, (node) => {
    if (liveRunes.has(runeOf(node))) found = "live";
    else if (isJsxAttribute(node) && /^on/i.test(jsxAttributeName(node))) {
      const opening = node.parent.parent as JsxTagged;
      if (isHostTag(opening)) found = "live";
      else if (!components.has(jsxTagName(opening))) found = "unknown";
    }
    return found === "live" ? false : undefined;
  });
  return found;
}

export function moduleFacts(tree: SourceFile): ModuleFacts {
  const local = componentFunctions(tree);
  const components = new Map([...exportedComponents(tree)].map(([name, fn]) => [name, livenessOf(fn, local)]));
  return { ...exportEdges(tree), components };
}

// `fileOf` answers for the re-exports of every module reached; `file` is the module the import names.
export function linkFacts(
  file: string,
  factsOf: (file: string) => ModuleFacts,
  fileOf: (specifier: string, importer: string) => string | undefined,
): Facts {
  const find = (from: string, name: string, seen: Set<string>): Found | undefined => {
    const key = `${from}\n${name}`;
    if (seen.has(key)) return undefined;
    seen.add(key);
    const facts = factsOf(from);
    if (facts.own.has(name)) return { origin: key, liveness: facts.components.get(name) };
    const edge = facts.names.find((candidate) => candidate.exported === name);
    if (edge !== undefined) {
      const target = fileOf(edge.specifier, from);
      return target === undefined ? undefined : find(target, edge.imported, seen);
    }
    if (name === "default") return undefined;
    const origins = new Map<string, Found>();
    for (const specifier of facts.stars) {
      const target = fileOf(specifier, from);
      const found = target === undefined ? undefined : find(target, name, new Set(seen));
      if (found !== undefined) origins.set(found.origin, found);
    }
    return origins.size === 1 ? [...origins.values()][0] : undefined;
  };
  const names = new Set<string>();
  const reached = new Set([file]);
  for (const from of reached) {
    const facts = factsOf(from);
    for (const name of facts.own) if (from === file || name !== "default") names.add(name);
    for (const { exported } of facts.names) if (from === file || exported !== "default") names.add(exported);
    for (const specifier of facts.stars) {
      const target = fileOf(specifier, from);
      if (target !== undefined) reached.add(target);
    }
  }
  const linked = new Map<string, Liveness>();
  for (const name of names) {
    const liveness = find(file, name, new Set())?.liveness;
    if (liveness !== undefined) linked.set(name, liveness);
  }
  return linked;
}
