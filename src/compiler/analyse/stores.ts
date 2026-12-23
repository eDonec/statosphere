import ss1420 from "../diagnostics/ss1420.ts";
import {
  type CallExpression,
  isCallExpression,
  isIdentifier,
  isNumericLiteral,
  isObjectLiteralExpression,
  isPropertyAssignment,
  isShorthandPropertyAssignment,
  isMethodDeclaration,
  isStringLiteral,
  moduleConstants,
  moduleExports,
  type Node,
  runeOf,
  topLevelNames,
  unwrap,
  walk,
} from "../ts/nodes.ts";
import { rangeOf, refuse, reportAt, type Work } from "./index.ts";
import type { StoreModel } from "./model.ts";
import { keyword } from "./state.ts";

const outside = "A `$store` that is not `export const name = $store(initial, { … })` at module scope, with literal options,";

function optionsOf(work: Work, options: Node | undefined): Map<string, Node> {
  const found = new Map<string, Node>();
  if (options === undefined) return found;
  if (!isObjectLiteralExpression(options)) return refuse(work, options, outside, "none");
  for (const entry of options.properties) {
    if (!isPropertyAssignment(entry) && !isShorthandPropertyAssignment(entry) && !isMethodDeclaration(entry)) return refuse(work, entry, outside, "none");
    const name: Node = entry.name;
    if (!isIdentifier(name) && !isStringLiteral(name)) return refuse(work, entry, outside, "none");
    found.set(name.text, isPropertyAssignment(entry) ? unwrap(entry.initializer) : entry);
  }
  return found;
}

function readStore(work: Work, name: string, call: CallExpression): StoreModel | undefined {
  const [initial, given, extra] = call.arguments;
  if (initial === undefined || extra !== undefined) refuse(work, call, outside, "none");
  const options = optionsOf(work, given === undefined ? undefined : unwrap(given));
  const text = (option: string, accepted: (value: string) => boolean): string | undefined => {
    const value = options.get(option);
    if (value === undefined) return undefined;
    if (!isStringLiteral(value) || !accepted(value.text)) return refuse(work, value, outside, "none");
    return value.text;
  };
  const persist = text("persist", (value) => value === "local" || value === "session") as StoreModel["persist"];
  const key = text("key", (value) => value !== "");
  if (persist !== undefined && key === undefined) {
    reportAt(work, ss1420, options.get("persist") as Node, name);
    return undefined;
  }
  const version = options.get("version");
  if (version !== undefined && !isNumericLiteral(version)) refuse(work, version, outside, "none");
  const migrate = options.get("migrate");
  if (migrate !== undefined && isMethodDeclaration(migrate)) refuse(work, migrate, "A `migrate` written as a method, where `migrate: (old, version) => …` is compiled,", "none");
  const reflect: { field: string; attribute: string }[] = [];
  const reflected = options.get("reflect");
  if (reflected !== undefined) {
    for (const [field, value] of optionsOf(work, reflected)) {
      if (!isStringLiteral(value) || !/^data-[a-z][a-z0-9-]*$/.test(value.text)) refuse(work, value, "A `reflect` attribute that is not a literal `data-` name in lower case", "none");
      reflect.push({ field, attribute: value.text });
    }
  }
  return {
    name,
    call: rangeOf(call),
    initial: rangeOf(initial),
    persist,
    key,
    version: version === undefined ? "1" : version.getText(),
    migrate: migrate === undefined ? undefined : rangeOf(isShorthandPropertyAssignment(migrate) ? migrate.name : migrate),
    reflect,
  };
}

export function readStores(work: Work): void {
  const { tree } = work.input;
  const known = new Map<Node, string>(moduleConstants(tree).filter(({ declaration }) => keyword(declaration) === "const").map(({ value, name }) => [value, name]));
  const exported = moduleExports(tree);
  const names = new Set([...exported.declarations.flatMap(topLevelNames), ...exported.lists.flatMap(({ specifiers }) => specifiers.map(({ local }) => local))]);
  walk(tree, (node) => {
    if (runeOf(node) !== "$store" || !isCallExpression(node)) return undefined;
    const name = known.get(node);
    if (name === undefined || !names.has(name) || !isIdentifier(node.expression)) return refuse(work, node, outside, "none");
    const store = readStore(work, name, node);
    if (store !== undefined) work.module.stores.push(store);
    return undefined;
  });
}

export function declaresStore(work: Work, statement: Node): boolean {
  return work.module.stores.some(({ call }) => statement.getStart() <= call.start && call.end <= statement.end);
}
