import {
  aliasedName,
  attributeValue,
  type ComponentFunction,
  componentFunctions,
  declaredNames,
  functionNameOf,
  handlerIn,
  type Identifier,
  identifiersIn,
  importedAs,
  isArrowFunction,
  isBinaryExpression,
  isBindingElement,
  isCallExpression,
  isComponentFunction,
  isConditionalExpression,
  isFunctionDeclaration,
  isFunctionExpression,
  isHostTag,
  isIdentifier,
  isJsxAttribute,
  isJsxSpreadAttribute,
  isObjectBindingPattern,
  isJsxElement,
  isJsxFragment,
  isJsxSelfClosingElement,
  isParameterDeclaration,
  isPropertyAccessExpression,
  isStringLiteral,
  isVariableDeclaration,
  type JsxTagged,
  jsxAttributeName,
  jsxOpenings,
  jsxTagName,
  mapCallbackOf,
  moduleConstants,
  namespaceImports,
  type Node,
  propsBase,
  rootTagOf,
  runeOf,
  runtimeImports,
  scopeOf,
  type SourceFile,
  SyntaxKind,
  unwrap,
  unwrapAll,
  valueImports,
  walk,
} from "../ts/nodes.ts";
import { type Fact, livenessOf, type SharedFact, shareable, sharedOf, usedAsShared } from "./facts.ts";

// Where a value may come from: state of the component, one of its props, or a name another module exports.
type Origin = { kind: "state" } | { kind: "prop"; name: string } | { kind: "import"; specifier: string; name: string };

export type Target = { local: string } | { specifier: string; name: string };

export interface Pass {
  target: Target;
  prop: string;
  place: string;
  value: readonly Origin[];
  row: readonly Origin[];
  // Which tag of the module it stands on, and the names written on that tag.
  opening: number;
  given: readonly string[];
  // It stands in a side of a condition, which the build may render with no value for what it is passed.
  hidden: boolean;
  // `value` is a handler that the component wrote.
  handler?: true;
  // A spread of the props, which passes on every name but these.
  except?: readonly string[];
}

// A component that is the whole result of another, and what tells whether that other one is live.
interface RootUse {
  target: Target;
  live: boolean;
  uses: readonly { specifier: string; name: string }[];
}

export interface ModulePasses {
  roots: ReadonlyMap<string, RootUse>;
  components: ReadonlyMap<string, readonly Pass[]>;
  // The props each component can read, or undefined for all of them.
  takes: ReadonlyMap<string, readonly string[] | undefined>;
  imports: readonly string[];
}

export interface Follow {
  place: string;
  handler: boolean;
}

// For each component of a module, the props some parent passes state or a handler to, each with the first place that does.
export type Followed = ReadonlyMap<string, ReadonlyMap<string, Follow>>;

const isFunction = (node: Node): boolean => isArrowFunction(node) || isFunctionExpression(node) || isFunctionDeclaration(node);

const isJsx = (node: Node): boolean => isJsxElement(node) || isJsxSelfClosingElement(node) || isJsxFragment(node);

const isLiveShared = (fact: SharedFact | Fact | undefined): boolean => fact?.kind === "store" || (fact?.kind === "context" && fact.live);

function placeOf(tree: SourceFile, file: string, opening: JsxTagged, given: string): string {
  const before = tree.text.slice(0, opening.getStart()).split("\n");
  return `\`<${jsxTagName(opening)} ${given}>\` in ${file}:${before.length}:${(before.at(-1) ?? "").length + 1}`;
}

function originsIn(tree: SourceFile, fn: ComponentFunction): { of(node: Node): Origin[]; listOf(node: Node): Origin[]; isFunctionName(node: Node): boolean } {
  const parameter = fn.parameters[0];
  const declared = new Map<string, Identifier[]>();
  for (const id of declaredNames(fn)) declared.set(id.text, [...(declared.get(id.text) ?? []), id]);
  const constants = new Map(moduleConstants(tree).map(({ name, value }) => [name, value]));
  const imports = valueImports(tree);
  const namespaces = namespaceImports(tree);

  const declarationOf = (id: Identifier): Node | undefined => {
    let found: { name: Identifier; scope: Node } | undefined;
    for (const name of declared.get(id.text) ?? []) {
      const scope = scopeOf(name);
      if (id.getStart() < scope.getStart() || scope.end < id.end) continue;
      if (found === undefined || scope.getStart() >= found.scope.getStart()) found = { name, scope };
    }
    return found?.name;
  };
  const memberOf = (id: Identifier): string | undefined => (isPropertyAccessExpression(id.parent) && id.parent.expression === id ? id.parent.name.text : undefined);
  const outside = (id: Identifier): Origin[] => {
    const name = aliasedName(tree, id.text);
    const constant = constants.get(name);
    if (constant !== undefined) return isLiveShared(sharedOf(constant) as SharedFact | undefined) ? [{ kind: "state" }] : [];
    const imported = imports.find(({ local }) => local === name);
    if (imported !== undefined) return [{ kind: "import", specifier: imported.specifier, name: imported.name }];
    const space = namespaces.find(({ local }) => local === name);
    const member = memberOf(id);
    return space === undefined || member === undefined ? [] : [{ kind: "import", specifier: space.specifier, name: member }];
  };
  const propOf = (id: Identifier, name: Node): Origin[] => {
    const member = memberOf(id);
    const whole: Origin[] = member === undefined ? [] : [{ kind: "prop", name: member }];
    let element: Node = name.parent;
    if (element === parameter) return whole;
    while (element.parent.parent !== parameter) element = element.parent;
    if (!isBindingElement(element) || element.dotDotDotToken !== undefined) return whole;
    const key = element.propertyName ?? element.name;
    return key !== undefined && (isIdentifier(key) || isStringLiteral(key)) ? [{ kind: "prop", name: key.text }] : [];
  };
  const declaring = (name: Node): Node => {
    let node = name.parent;
    while (isBindingElement(node) || (!isVariableDeclaration(node) && !isParameterDeclaration(node) && !isFunction(node) && node.parent !== undefined && node !== fn)) node = node.parent;
    return node;
  };
  const from = (id: Identifier, seen: Set<Node>, enter: (node: Node) => Origin[]): Origin[] => {
    const name = declarationOf(id);
    if (name === undefined) return outside(id);
    const declaration = declaring(name);
    if (declaration === parameter) return propOf(id, name);
    if (seen.has(declaration)) return [];
    seen.add(declaration);
    if (isFunctionDeclaration(declaration)) return enter(declaration);
    const value = isVariableDeclaration(declaration) ? declaration.initializer : undefined;
    if (value === undefined) return [];
    const rune = runeOf(unwrap(value));
    return rune === "$state" || rune === "$resource" ? [{ kind: "state" }] : enter(value);
  };
  const read = (node: Node, seen: Set<Node>): Origin[] =>
    identifiersIn(node).flatMap((id) => {
      for (let outer: Node = id; outer !== node; ) {
        outer = outer.parent;
        if (isJsx(outer)) return [];
      }
      return from(id, seen, (inner) => read(inner, seen));
    });
  // What the items of a `.map()` come from, by the names `rootOf` follows; what a `.filter()` reads is left out.
  const list = (node: Node, seen: Set<Node>): Origin[] => {
    const inner = unwrapAll(node);
    if (isIdentifier(inner)) return from(inner, seen, (value) => list(value, seen));
    if (isPropertyAccessExpression(inner)) {
      const own = isIdentifier(inner.expression) ? from(inner.expression, new Set(seen), () => []) : [];
      return own.length > 0 ? own : list(inner.expression, seen);
    }
    if (!isCallExpression(inner)) return [];
    if (runeOf(inner) !== undefined) return inner.arguments[0] === undefined ? [] : list(inner.arguments[0], seen);
    return isPropertyAccessExpression(inner.expression) ? list(inner.expression.expression, seen) : [];
  };
  return {
    of: (node) => read(node, new Set()),
    listOf: (node) => list(node, new Set()),
    isFunctionName(node) {
      const name = isIdentifier(node) ? declarationOf(node) : undefined;
      const declaration = name === undefined ? undefined : declaring(name);
      return declaration !== undefined && (isFunctionDeclaration(declaration) || (isVariableDeclaration(declaration) && declaration.initializer !== undefined && isFunction(unwrap(declaration.initializer))));
    },
  };
}

function isInSide(fn: ComponentFunction, opening: Node): boolean {
  for (let inner: Node = opening; inner !== fn; inner = inner.parent) {
    const { parent } = inner;
    if (isConditionalExpression(parent) && parent.condition !== inner) return true;
    if (isBinaryExpression(parent) && parent.right === inner && parent.operatorToken.kind === SyntaxKind.AmpersandAmpersandToken) return true;
  }
  return false;
}

function rootsOf(tree: SourceFile): Map<string, RootUse> {
  const found = new Map<string, RootUse>();
  const local = componentFunctions(tree);
  let shared: { own: Set<string>; candidates: Set<string> } | undefined;
  for (const [name, fn] of local) {
    const opening = rootTagOf(fn);
    if (opening === undefined || !isIdentifier(opening.tagName)) continue;
    const tag = jsxTagName(opening);
    shared ??= sharedIn(tree);
    const used = usedAsShared(fn, shared.candidates);
    found.set(name === "" ? "default" : name, {
      target: importedAs(tree, tag) ?? { local: tag },
      live: livenessOf(fn, local) !== "static" || [...used].some((read) => shared?.own.has(aliasedName(tree, read))),
      uses: [...used].flatMap((read) => {
        const [space = "", member] = read.split(".");
        if (member === undefined) return valueImports(tree).filter((entry) => entry.local === aliasedName(tree, read));
        return namespaceImports(tree).filter((entry) => entry.local === space).map(({ specifier }) => ({ specifier, name: member }));
      }),
    });
  }
  return found;
}

function sharedIn(tree: SourceFile): { own: Set<string>; candidates: Set<string> } {
  const own = new Set(moduleConstants(tree).filter(({ value }) => isLiveShared(sharedOf(value) as SharedFact | undefined)).map(({ name }) => name));
  return { own, candidates: new Set([...shareable(tree), ...own]) };
}

function passesOf(tree: SourceFile, file: string, fn: ComponentFunction, openings: readonly JsxTagged[]): Pass[] {
  const found: Pass[] = [];
  let origins: ReturnType<typeof originsIn> | undefined;
  for (const opening of openings) {
    const tag = jsxTagName(opening);
    const target = importedAs(tree, tag) ?? { local: tag };
    const rowOf = (): Origin[] => {
      const row: Origin[] = [];
      for (let outer: Node = opening; outer !== fn; outer = outer.parent) {
        const { parent } = outer;
        if (isCallExpression(parent) && mapCallbackOf(parent) === outer && isPropertyAccessExpression(parent.expression)) {
          origins ??= originsIn(tree, fn);
          row.push(...origins.listOf(parent.expression.expression));
        }
      }
      return row;
    };
    const on = { target, hidden: isInSide(fn, opening), opening: opening.getStart(), given: opening.attributes.properties.filter(isJsxAttribute).map(jsxAttributeName) };
    for (const attribute of opening.attributes.properties) {
      if (isJsxSpreadAttribute(attribute)) {
        const base = propsBase(attribute.expression);
        if (base !== undefined) found.push({ ...on, prop: "", place: placeOf(tree, file, opening, `{...${base.name}}`), value: [], row: rowOf(), except: [...base.except, ...on.given] });
        continue;
      }
      if (!isJsxAttribute(attribute)) continue;
      const prop = jsxAttributeName(attribute);
      const given = attributeValue(attribute);
      if (given === undefined || isStringLiteral(given) || prop === "key" || prop === "load") continue;
      const inner = unwrap(given);
      const place = placeOf(tree, file, opening, `${prop}={…}`);
      const { written, props } = handlerIn(attribute);
      if (written || props.length > 0) {
        found.push({ ...on, prop, place, value: props.map((name) => ({ kind: "prop", name })), row: rowOf(), ...(written && { handler: true }) });
        continue;
      }
      origins ??= originsIn(tree, fn);
      if (isJsx(inner) || origins.isFunctionName(inner)) continue;
      const value = origins.of(given);
      if (value.length > 0) found.push({ ...on, prop, place, value, row: rowOf() });
    }
  }
  return found;
}

export function modulePasses(tree: SourceFile, file: string): ModulePasses {
  const openings = new Map<ComponentFunction, JsxTagged[]>();
  for (const opening of jsxOpenings(tree)) {
    if (isHostTag(opening) || !isIdentifier(opening.tagName) || opening.attributes.properties.length === 0) continue;
    let fn: Node | undefined = opening.parent;
    while (fn !== undefined && !isComponentFunction(fn, { pageModule: true })) fn = fn.parent;
    if (fn === undefined) continue;
    const known = openings.get(fn as ComponentFunction);
    if (known === undefined) openings.set(fn as ComponentFunction, [opening]);
    else known.push(opening);
  }
  const takes = new Map<string, readonly string[] | undefined>();
  walk(tree, (node) => {
    if (!isComponentFunction(node, { pageModule: true })) return undefined;
    const parameter = node.parameters[0]?.name;
    const elements = parameter !== undefined && isObjectBindingPattern(parameter) ? parameter.elements : [];
    const whole = (parameter !== undefined && isIdentifier(parameter)) || elements.some(({ dotDotDotToken }) => dotDotDotToken !== undefined);
    const names = elements.flatMap(({ propertyName, name }) => {
      const key = propertyName ?? name;
      return key !== undefined && (isIdentifier(key) || isStringLiteral(key)) ? [key.text] : [];
    });
    takes.set(functionNameOf(node) ?? "default", whole ? undefined : names);
    return undefined;
  });
  const components = new Map<string, Pass[]>();
  for (const [fn, inside] of openings) {
    const name = functionNameOf(fn) ?? "default";
    const found = passesOf(tree, file, fn, inside);
    if (found.length > 0) components.set(name, [...(components.get(name) ?? []), ...found]);
  }
  const imports = new Set(runtimeImports(tree));
  if (/\bimport\s*\(/.test(tree.text)) {
    walk(tree, (node) => {
      const [specifier] = isCallExpression(node) && node.expression.kind === SyntaxKind.ImportKeyword ? node.arguments : [];
      if (specifier !== undefined && isStringLiteral(specifier)) imports.add(specifier.text);
      return undefined;
    });
  }
  return { roots: rootsOf(tree), components, takes, imports: [...imports] };
}

export function followPasses(modules: ReadonlyMap<string, ModulePasses>, find: (specifier: string, name: string, importer: string) => Fact | undefined): ReadonlyMap<string, Followed> {
  interface Edge extends Pass {
    file: string;
    to: string;
  }
  const edges = new Map<string, Edge[]>();
  const keyOf = (file: string, name: string): string => `${file}\n${name}`;
  for (const [file, { components }] of modules) {
    for (const [name, passes] of components) {
      edges.set(
        keyOf(file, name),
        passes.flatMap((pass) => {
          if ("local" in pass.target) return [{ ...pass, file, to: keyOf(file, pass.target.local) }];
          const fact = find(pass.target.specifier, pass.target.name, file);
          return fact?.kind === "component" ? [{ ...pass, file, to: keyOf(fact.file, fact.name) }] : [];
        }),
      );
    }
  }
  const order: string[] = [];
  const seen = new Set<string>();
  const visit = (key: string): void => {
    if (seen.has(key)) return;
    seen.add(key);
    for (const { to } of edges.get(key) ?? []) visit(to);
    order.unshift(key);
  };
  for (const key of edges.keys()) visit(key);

  const live = new Map<string, Map<string, Follow>>();
  const follows = (key: string, file: string, origins: readonly Origin[], handler = false): boolean =>
    origins.some((origin) => {
      if (origin.kind === "state") return !handler;
      return origin.kind === "prop" ? live.get(key)?.get(origin.name)?.handler === handler : !handler && isLiveShared(find(origin.specifier, origin.name, file));
    });
  const isTaken = (key: string, prop: string): boolean => {
    const [file = "", name = ""] = key.split("\n");
    const takes = modules.get(file)?.takes;
    return takes?.has(name) === true && takes.get(name)?.includes(prop) !== false;
  };
  const add = (key: string, prop: string, follow: Follow): boolean => {
    const props = live.get(key) ?? new Map<string, Follow>();
    const known = props.get(prop);
    if ((known !== undefined && (known.handler || !follow.handler)) || (follow.handler && !isTaken(key, prop))) return false;
    live.set(key, props.set(prop, follow));
    return true;
  };
  const passing = new Set<string>();
  // Parents come before children, so one pass settles all but components that render each other.
  for (let changed = true; changed; ) {
    changed = false;
    for (const key of order) {
      for (const { file, to, prop, place, value, row, handler, except, given, opening } of edges.get(key) ?? []) {
        if (follows(key, file, row)) continue;
        const tag = `${key}\n${opening}`;
        const send = (name: string, isHandler: boolean): void => {
          if (add(to, name, { place, handler: isHandler })) changed = true;
          if (isHandler || passing.has(tag)) return;
          passing.add(tag);
          changed = true;
        };
        if (except === undefined) {
          const isHandler = handler === true || follows(key, file, value, true);
          if (isHandler || follows(key, file, value)) send(prop, isHandler);
          continue;
        }
        for (const [name, follow] of [...(live.get(key) ?? [])]) if (!except.includes(name)) send(name, follow.handler);
        // A push holds every live prop of the child, so what a spread may hold of them has to be live here too.
        if (!passing.has(tag)) continue;
        for (const [name, follow] of [...(live.get(to) ?? [])]) if (!follow.handler && !except.includes(name) && !given.includes(name) && add(key, name, follow)) changed = true;
      }
    }
  }
  const byFile = new Map<string, Map<string, ReadonlyMap<string, Follow>>>();
  for (const [key, props] of live) {
    const [file = "", name = ""] = key.split("\n");
    const components = byFile.get(file) ?? new Map<string, ReadonlyMap<string, Follow>>();
    byFile.set(file, components.set(name, new Map([...props].sort(([one], [other]) => (one < other ? -1 : 1)))));
  }
  return byFile;
}
