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
import { guarded, rangeOf, refuse, reportAt, type Work } from "./index.ts";
import type { StoreModel } from "./model.ts";
import { keyword } from "./state.ts";

const outside = "A `$store` that is not `export const name = $store(initial, { … })` at module scope, with literal options,";

const why = "The compiler reads the options at build time, and gives the store one name that every module shares.";

const fixes = {
  options: "Write the options in the call, each with a plain name: `{ persist: \"local\", key: \"cart\", version: 1 }`.",
  persist: "Write `persist: \"local\"` to keep the store for the next visit, or `persist: \"session\"` to keep it for this tab.",
  key: "Write the key as a text, such as `key: \"cart\"`; the browser keeps the store under it.",
  version: "Write the version as a number, such as `version: 2`, and raise it when the fields change.",
};

function optionsOf(work: Work, options: Node | undefined): Map<string, Node> {
  const found = new Map<string, Node>();
  if (options === undefined) return found;
  if (!isObjectLiteralExpression(options)) return refuse(work, options, outside, why, fixes.options);
  for (const entry of options.properties) {
    if (!isPropertyAssignment(entry) && !isShorthandPropertyAssignment(entry) && !isMethodDeclaration(entry)) return refuse(work, entry, outside, why, fixes.options);
    const name: Node = entry.name;
    if (!isIdentifier(name) && !isStringLiteral(name)) return refuse(work, entry, outside, why, fixes.options);
    found.set(name.text, isPropertyAssignment(entry) ? unwrap(entry.initializer) : entry);
  }
  return found;
}

function readStore(work: Work, name: string, call: CallExpression): StoreModel | undefined {
  const [initial, given, extra] = call.arguments;
  if (initial === undefined || extra !== undefined) refuse(work, call, outside, why, `Give the first values and, if it needs any, one object of options: \`$store({ count: 0 }, { persist: "local", key: "${name}" })\`.`);
  const options = optionsOf(work, given === undefined ? undefined : unwrap(given));
  const text = (option: "persist" | "key", accepted: (value: string) => boolean): string | undefined => {
    const value = options.get(option);
    if (value === undefined) return undefined;
    if (!isStringLiteral(value) || !accepted(value.text)) return refuse(work, value, outside, why, fixes[option]);
    return value.text;
  };
  const persist = text("persist", (value) => value === "local" || value === "session") as StoreModel["persist"];
  const key = text("key", (value) => value !== "");
  if (persist !== undefined && key === undefined) {
    reportAt(work, ss1420, options.get("persist") as Node, name);
    return undefined;
  }
  const version = options.get("version");
  if (version !== undefined && !isNumericLiteral(version)) refuse(work, version, outside, why, fixes.version);
  const migrate = options.get("migrate");
  if (migrate !== undefined && isMethodDeclaration(migrate)) {
    refuse(work, migrate, "A `migrate` written as a method, where `migrate: (old, version) => …` is compiled,", "The function is copied into the script as a value, and a method is none.", "Write it as a function: `migrate: (old, version) => ({ … })`.");
  }
  const reflect: { field: string; attribute: string }[] = [];
  const reflected = options.get("reflect");
  if (reflected !== undefined) {
    for (const [field, value] of optionsOf(work, reflected)) {
      if (!isStringLiteral(value) || !/^data-[a-z][a-z0-9-]*$/.test(value.text)) {
        refuse(work, value, "A `reflect` attribute that is not a literal `data-` name in lower case", "The attribute goes on `<html>` before the page shows, so the build writes its name into the page.", `Write \`reflect: { ${field}: "data-${field.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}" }\`.`);
      }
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
  walk(tree, guarded((node) => {
    if (runeOf(node) !== "$store" || !isCallExpression(node)) return undefined;
    const name = known.get(node);
    if (name === undefined || !names.has(name) || !isIdentifier(node.expression)) {
      return refuse(work, node, outside, "One object is the store of the whole page, and every module that reads it imports it by name.", `Write \`export const ${name ?? "cart"} = ${node.getText()};\` outside every function, in a module that the components import.`);
    }
    const store = readStore(work, name, node);
    if (store !== undefined) work.module.stores.push(store);
    return undefined;
  }));
}

export function declaresStore(work: Work, statement: Node): boolean {
  return work.module.stores.some(({ call }) => statement.getStart() <= call.start && call.end <= statement.end);
}
