import {
  type ComponentFunction,
  declaredNames,
  type Identifier,
  isArrayLiteralExpression,
  isCallExpression,
  isIdentifier,
  isPropertyAccessExpression,
  isVariableDeclaration,
  mapCallbackOf,
  moduleConstants,
  type Node,
  runeOf,
  scopeOf,
  type SourceFile,
  unwrapAll,
  valueImports,
} from "../ts/nodes.ts";
import { sharedOf } from "./facts.ts";
import { links } from "./lists.ts";

// A field of a store that another module exports.
export interface StoreField {
  specifier: string;
  name: string;
  field: string;
}

export function declarationsIn(fn: ComponentFunction): (id: Identifier) => Node | undefined {
  const declared = new Map<string, Identifier[]>();
  for (const id of declaredNames(fn)) declared.set(id.text, [...(declared.get(id.text) ?? []), id]);
  return (id) => {
    let found: { name: Identifier; scope: Node } | undefined;
    for (const name of declared.get(id.text) ?? []) {
      const scope = scopeOf(name);
      if (id.getStart() < scope.getStart() || scope.end < id.end) continue;
      if (found === undefined || scope.getStart() >= found.scope.getStart()) found = { name, scope };
    }
    return found?.name;
  };
}

// The sources of the lists whose rows hold this node.
export function rowsAround(fn: ComponentFunction, node: Node): Node[] {
  const found: Node[] = [];
  for (let outer: Node = node; outer !== fn; outer = outer.parent) {
    const { parent } = outer;
    if (isCallExpression(parent) && mapCallbackOf(parent) === outer && isPropertyAccessExpression(parent.expression)) found.push(parent.expression.expression);
  }
  return found;
}

// Whether the build renders no row of a list with this source, or the field of a store that tells.
export function emptyStart(tree: SourceFile, fn: ComponentFunction): (source: Node) => boolean | StoreField {
  const declarationOf = declarationsIn(fn);
  const startOf = (node: Node): boolean | StoreField => {
    const inner = unwrapAll(node);
    if (isArrayLiteralExpression(inner)) return inner.elements.length === 0;
    if (isIdentifier(inner)) {
      const declaration = declarationOf(inner)?.parent;
      const value = declaration !== undefined && isVariableDeclaration(declaration) && declaration.initializer !== undefined ? unwrapAll(declaration.initializer) : undefined;
      const rune = value === undefined ? undefined : runeOf(value);
      const first = value !== undefined && isCallExpression(value) && (rune === "$state" || rune === "$derived") ? value.arguments[0] : undefined;
      return first !== undefined && startOf(first);
    }
    if (isCallExpression(inner)) return isPropertyAccessExpression(inner.expression) && links.has(inner.expression.name.text) && startOf(inner.expression.expression);
    if (!isPropertyAccessExpression(inner) || !isIdentifier(inner.expression) || declarationOf(inner.expression) !== undefined) return false;
    const { text } = inner.expression;
    const field = inner.name.text;
    const own = moduleConstants(tree).find(({ name }) => name === text)?.value;
    const shared = own === undefined ? undefined : sharedOf(own);
    if (shared !== undefined) return shared.kind === "store" && shared.empty.includes(field);
    const imported = valueImports(tree).find(({ local }) => local === text);
    return imported === undefined ? false : { specifier: imported.specifier, name: imported.name, field };
  };
  return startOf;
}
