import ss1020 from "../diagnostics/ss1020.ts";
import {
  type CallExpression,
  type Identifier,
  type ImportSpecifier,
  importedName,
  isArrayBindingPattern,
  isArrowFunction,
  isBindingElement,
  isBlock,
  isCallExpression,
  isComponentFunction,
  isFunctionLikeDeclaration,
  isIdentifier,
  isImportDeclaration,
  isJsxAttribute,
  isJsxExpression,
  isNamedImports,
  isNamespaceImport,
  isPropertyAccessExpression,
  isStringLiteral,
  isVariableDeclaration,
  isWrapper,
  jsxAttributeName,
  jsxOpenings,
  type Node,
  type SourceFile,
  SyntaxKind,
  topLevelNames,
  type VariableDeclaration,
  walk,
} from "../ts/nodes.ts";
import { failNames } from "./failed.ts";
import { contains, reportAt, type Work } from "./index.ts";

const packages: ReadonlySet<string> = new Set(["react", "react-dom", "preact", "preact/hooks", "preact/compat"]);

// What the author wrote at one use of the name, as far as it is the usual form.
interface Use {
  tree: SourceFile;
  call: CallExpression | undefined;
  names: readonly string[];
  first: string;
  type: string;
}

interface Entry {
  instead: string;
  why: string;
  fix(use: Use): string;
}

const oneLine = (node: Node): string => {
  const lines = node.getText().split("\n").map((line) => line.trim());
  return lines.length === 1 ? (lines[0] as string) : `${lines[0]} … ${lines.at(-1)}`;
};

const nameOf = ({ names }: Use, other: string): string => names[0] ?? other;

const isEmptyList = (node: Node | undefined): boolean => node !== undefined && /^\[\s*\]$/.test(node.getText());

const givesCleanup = (fn: Node | undefined): boolean => {
  let found = false;
  if (fn !== undefined && isFunctionLikeDeclaration(fn) && fn.body !== undefined) {
    if (!isBlock(fn.body)) return false;
    walk(fn.body, (node) => {
      if (isFunctionLikeDeclaration(node)) return false;
      if (node.kind === SyntaxKind.ReturnStatement) found = true;
      return undefined;
    });
  }
  return found;
};

const bodyValue = (fn: Node | undefined): string | undefined => (fn !== undefined && isArrowFunction(fn) && !isBlock(fn.body) ? oneLine(fn.body).replace(/^\((.*)\)$/s, "$1") : undefined);

const effect: Entry = {
  instead: "`$effect`",
  why: "It takes one function and no list: the compiler finds the state the function reads, and runs it again after that state changes. The function may return its cleanup.",
  fix: ({ call, first }) => {
    const [fn, list] = call?.arguments ?? [];
    if (isEmptyList(list) && !givesCleanup(fn)) return `$client(${first});\n\`$client\` runs once, when the component starts, as an empty list asked for.`;
    return `$effect(${first || "() => { … }"});`;
  },
};

const plainComponent = (what: string): string => `Declare the component as a function at module scope: \`function ${what}(…) { return …; }\`.`;

const isElementRef = ({ tree, names, type }: Use): boolean => {
  if (/Element>?$/.test(type)) return true;
  let found = false;
  walk(tree, (node) => {
    if (isJsxAttribute(node) && jsxAttributeName(node) === "ref" && node.initializer !== undefined && isJsxExpression(node.initializer)) found ||= names.includes(node.initializer.expression?.getText() ?? "");
    return found ? false : undefined;
  });
  return found;
};

const assignment: Entry = {
  instead: "a plain assignment",
  why: "An assignment writes the few places of the page that read the state, so there is no render to put off.",
  fix: ({ call }) => (call === undefined ? "Assign the state directly: `query = e.currentTarget.value`." : "Remove the call, and assign or read the state directly."),
};

const known: Readonly<Record<string, Entry>> = {
  useState: {
    instead: "`$state`",
    why: "State is a variable that is assigned directly, and the page follows it. An array or an object is replaced, never changed in place.",
    fix: (use) => {
      const [name = "count", setter] = use.names;
      const first = bodyValue(use.call?.arguments[0]) ?? (use.first || (use.call === undefined ? "0" : ""));
      return `let ${name} = $state${use.type}(${first});${setter === undefined ? ` Then \`${name} = …\` changes it.` : `\nThen \`${name} = …\` replaces \`${setter}(…)\`.`}`;
    },
  },
  useReducer: {
    instead: "`$state` and a function",
    why: "State is a variable that is assigned directly, so a function that gives the next state needs nothing around it.",
    fix: (use) => {
      const [name = "state", dispatch = "dispatch"] = use.names;
      const [reducer, initial] = use.call?.arguments ?? [];
      return `let ${name} = $state(${initial === undefined ? "initial" : oneLine(initial)});\nThen \`${name} = ${reducer !== undefined && isIdentifier(reducer) ? reducer.text : "reducer"}(${name}, action)\` replaces \`${dispatch}(action)\`.`;
    },
  },
  useEffect: effect,
  useLayoutEffect: effect,
  useInsertionEffect: effect,
  useMemo: {
    instead: "`$derived`",
    why: "It takes the expression itself, and the compiler finds the state it reads. A value that reads no state is a plain `const`.",
    fix: (use) => `const ${nameOf(use, "total")} = $derived(${bodyValue(use.call?.arguments[0]) ?? (use.first === "" ? "…" : `(${use.first})()`)});`,
  },
  useCallback: {
    instead: "a plain function",
    why: "A component runs once, in the build, so its functions are never made again.",
    fix: (use) => `const ${nameOf(use, "save")} = ${use.first || "() => { … }"};`,
  },
  useRef: {
    instead: "`$ref` for an element, and `$state` for a value",
    why: "A ref names an element, which is read directly, with no `.current`. A value that changes is state, also when nothing on the page shows it.",
    fix: (use) => {
      if (use.call === undefined) return "const field = $ref<HTMLInputElement>();\nWith `ref={field}` on the element, read it as `field.value`. For a value, write `let timer = $state(0);`.";
      const name = nameOf(use, "field");
      if (isElementRef(use)) return `const ${name} = $ref${use.type || "<HTMLElement>"}();\nKeep \`ref={${name}}\` on the element, and read \`${name}\` where the code reads \`${name}.current\`.`;
      return `let ${name} = $state${use.type}(${use.first});\nRead and assign \`${name}\` where the code has \`${name}.current\`. A value that one \`$effect\` alone uses can be a \`let\` inside its function.`;
    },
  },
  useContext: {
    instead: "`$use`",
    why: "It reads a context that `$context` made, as a `const` at the top of the component.",
    fix: (use) => `const ${nameOf(use, "theme")} = $use(${use.first || "Theme"});`,
  },
  createContext: {
    instead: "`$context`",
    why: "A context of the build has a fallback. One whose value is state is `$context.live`, and has none.",
    fix: (use) => {
      const name = nameOf(use, "Theme");
      return `export const ${name} = $context${use.type}(${use.first});\nIf its value is state, write \`export const ${name} = $context.live<…>();\`, with the type of the value.`;
    },
  },
  useId: {
    instead: "`$id`",
    why: "It gives an id that is the same in every build, for `id`, `for` and `aria-` attributes.",
    fix: (use) => `const ${nameOf(use, "id")} = $id();`,
  },
  useSyncExternalStore: {
    instead: "`$store`",
    why: "A store is one object that every component of the page can read and assign, by its fields.",
    fix: (use) => `export const cart = $store({ count: 0 });\nDeclare it in a module of its own, and read \`cart.count\` in the place of \`${nameOf(use, "count")}\`. A source outside the page is read in \`$client\`, which assigns the store.`,
  },
  useTransition: assignment,
  startTransition: assignment,
  useDeferredValue: assignment,
  useImperativeHandle: {
    instead: "a prop",
    why: "A parent never calls into a child: state goes down as a prop, and events come up as a handler.",
    fix: () => "Keep the state in the parent and pass it: `<Dialog open={open} onClose={() => (open = false)} />`.",
  },
  forwardRef: {
    instead: "a plain component",
    why: "A component takes no `ref`: the component that writes the element declares the `$ref` and uses it.",
    fix: (use) => `${plainComponent(nameOf(use, "Field"))} Declare \`const field = $ref<HTMLElement>();\` in it, and take a handler prop for what a parent has to do.`,
  },
  memo: {
    instead: "a plain component",
    why: "A component runs once, in the build, and then only the places that read a changed value are written, so there is no render to skip.",
    fix: (use) => plainComponent(nameOf(use, use.call?.arguments[0] !== undefined && isIdentifier(use.call.arguments[0]) ? use.call.arguments[0].text : "Row")),
  },
  lazy: {
    instead: "the `load` attribute",
    why: "Every component is already a script of its own, and `load` says when it starts.",
    fix: (use) => `Import the component as usual and write when it starts where it is used: \`<${nameOf(use, "Chart")} load="visible" />\`.`,
  },
  Suspense: {
    instead: "a condition on a `$resource`",
    why: "The HTML of the page is complete when it arrives, so only data that the browser loads is waited for.",
    fix: () => "{data.loading ? <p>Loading…</p> : <p>{data.value ?? \"\"}</p>}\nwith `const data = $resource(({ signal }) => …);`. Around anything else, remove `<Suspense>`.",
  },
  Fragment: {
    instead: "`<>…</>`",
    why: "The short form needs no import. A row of a list takes its `key` on an element.",
    fix: () => "<>…</>",
  },
  createPortal: {
    instead: "a `<dialog>` or a `popover` attribute",
    why: "The browser shows both above the page from wherever they stand, so the element stays in its component.",
    fix: () => "<dialog ref={dialog}>…</dialog>\nwith `const dialog = $ref<HTMLDialogElement>();`, and `dialog.showModal()` in a handler.",
  },
  StrictMode: {
    instead: "something to leave out",
    why: "The compiler makes its checks at build time, for every page.",
    fix: () => "Remove `<StrictMode>` and keep what is in it.",
  },
};

const isHook = (name: string): boolean => /^use[A-Z]/.test(name) && Object.hasOwn(known, name);

interface Imported {
  locals: Map<string, { name: string; at: ImportSpecifier }>;
  spaces: Set<string>;
}

function importsOf(tree: SourceFile): Imported {
  const locals: Imported["locals"] = new Map();
  const spaces = new Set<string>();
  for (const statement of tree.statements) {
    if (!isImportDeclaration(statement) || !isStringLiteral(statement.moduleSpecifier) || !packages.has(statement.moduleSpecifier.text)) continue;
    const { importClause } = statement;
    if (importClause === undefined || importClause.phaseModifier === SyntaxKind.TypeKeyword) continue;
    if (importClause.name !== undefined) spaces.add(importClause.name.text);
    const { namedBindings } = importClause;
    if (namedBindings === undefined) continue;
    if (isNamespaceImport(namedBindings)) spaces.add(namedBindings.name.text);
    else if (isNamedImports(namedBindings)) {
      for (const element of namedBindings.elements) {
        const name = importedName(element);
        if (!element.isTypeOnly && Object.hasOwn(known, name)) locals.set(element.name.text, { name, at: element });
      }
    }
  }
  return { locals, spaces };
}

const memberOf = (node: Node, spaces: ReadonlySet<string>): string | undefined =>
  isPropertyAccessExpression(node) && isIdentifier(node.expression) && spaces.has(node.expression.text) && Object.hasOwn(known, node.name.text) ? node.name.text : undefined;

const isKnownCallee = (callee: Node, { locals, spaces }: Imported): boolean => (isIdentifier(callee) ? locals.has(callee.text) : memberOf(callee, spaces) !== undefined);

function callsOf(tree: SourceFile, matches: (callee: Node) => boolean): CallExpression[] {
  const found: CallExpression[] = [];
  walk(tree, (node) => {
    if (isCallExpression(node) && matches(node.expression)) found.push(node);
    return undefined;
  });
  return found;
}

function declarationOf(call: Node): VariableDeclaration | undefined {
  let node = call;
  while (isWrapper(node.parent)) node = node.parent;
  return isVariableDeclaration(node.parent) && node.parent.initializer === node ? node.parent : undefined;
}

// The functions of the module, not components, that call React or another such function.
function spreadCalls(tree: SourceFile, direct: readonly CallExpression[]): { calls: CallExpression[]; names: Set<string> } {
  const calls = [...direct];
  const names = new Set<string>();
  for (let from = 0; from < calls.length; from += 1) {
    const call = calls[from] as CallExpression;
    const statement = tree.statements.find((found) => contains(found, call));
    if (statement === undefined) continue;
    let inComponent = false;
    for (let node: Node = call; node !== statement.parent; node = node.parent) inComponent ||= isComponentFunction(node, { pageModule: true });
    if (inComponent) continue;
    for (const name of topLevelNames(statement)) {
      if (names.has(name)) continue;
      names.add(name);
      calls.push(...callsOf(tree, (callee) => isIdentifier(callee) && callee.text === name));
    }
  }
  return { calls, names };
}

// The exports of a module that are nothing until its use of React is gone.
export function namesFromReact(tree: SourceFile): ReadonlySet<string> {
  const imported = importsOf(tree);
  return imported.locals.size + imported.spaces.size === 0 ? new Set() : spreadCalls(tree, callsOf(tree, (callee) => isKnownCallee(callee, imported))).names;
}

function useOf(tree: SourceFile, call: CallExpression | undefined): Use {
  const pattern = call === undefined ? undefined : declarationOf(call)?.name;
  const names =
    pattern === undefined
      ? []
      : isIdentifier(pattern)
        ? [pattern.text]
        : isArrayBindingPattern(pattern)
          ? pattern.elements.flatMap((element) => (isBindingElement(element) && element.name !== undefined && isIdentifier(element.name) ? [element.name.text] : []))
          : [];
  const [argument] = call?.arguments ?? [];
  const types = call?.typeArguments?.map(oneLine).join(", ");
  return { tree, call, names, first: argument === undefined ? "" : oneLine(argument), type: types === undefined ? "" : `<${types}>` };
}

export function findReact(work: Work): void {
  const { tree, session, facts } = work.input;
  const imported = importsOf(tree);
  const { locals, spaces } = imported;
  const hooks = callsOf(tree, (callee) => isIdentifier(callee) && isHook(callee.text) && !locals.has(callee.text));
  const sites = hooks.length === 0 ? [] : session.declarations(hooks.map(({ expression }) => expression), tree.fileName);
  const undeclared = hooks.filter((_, index) => (sites[index]?.length ?? 0) === 0);
  const direct = [...callsOf(tree, (callee) => isKnownCallee(callee, imported)), ...undeclared];
  const reported = new Set<string>();
  const report = (name: string, at: Node, matches: (callee: Node) => boolean): void => {
    if (reported.has(name)) return;
    reported.add(name);
    const { instead, why, fix } = known[name] as Entry;
    reportAt(work, ss1020, at, name, instead, why, fix(useOf(tree, direct.find(({ expression }) => matches(expression)))));
  };
  for (const [local, { name, at }] of locals) report(name, at, (callee) => isIdentifier(callee) && callee.text === local);
  walk(tree, (node) => {
    const name = memberOf(node, spaces);
    if (name !== undefined) report(name, node, (callee) => memberOf(callee, spaces) === name);
    return undefined;
  });
  for (const { expression } of undeclared) report((expression as Identifier).text, expression, (callee) => callee === expression || callee.getText() === expression.getText());

  const { calls, names } = spreadCalls(tree, direct);
  work.failed.calls.push(...calls);
  for (const name of [...names, ...locals.keys()]) work.failed.names.add(name);
  for (const opening of jsxOpenings(tree)) if (memberOf(opening.tagName, spaces) !== undefined) work.failed.tags.add(opening.getStart());
  for (const statement of tree.statements) {
    if (!isImportDeclaration(statement) || !isStringLiteral(statement.moduleSpecifier)) continue;
    const module = facts?.get(statement.moduleSpecifier.text);
    const bindings = statement.importClause?.namedBindings;
    const { name } = statement.importClause ?? {};
    if (name !== undefined && module?.get("default")?.kind === "refused") work.failed.names.add(name.text);
    if (bindings === undefined || !isNamedImports(bindings)) continue;
    for (const element of bindings.elements) if (module?.get(importedName(element))?.kind === "refused") work.failed.names.add(element.name.text);
  }
  if (facts !== undefined) work.failed.calls.push(...callsOf(tree, (callee) => isIdentifier(callee) && work.failed.names.has(callee.text) && !calls.some(({ expression }) => expression === callee)));
}

export function failReact(work: Work): void {
  for (const call of work.failed.calls) {
    const declaration = declarationOf(call);
    if (declaration !== undefined) failNames(work.components, declaration);
    for (const { fn, syntax } of work.components) if (contains(fn, call)) syntax.failed.add(call);
  }
}
